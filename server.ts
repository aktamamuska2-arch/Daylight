import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_GROQ_MODELS = [
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
];

function getGroqApiKey(): string | null {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key || key === 'MY_GROQ_API_KEY') {
    return null;
  }
  return key;
}

function mapGroqHttpError(status: number, bodyText: string): { status: number; code: string; error: string } {
  let upstreamMessage = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    upstreamMessage = parsed?.error?.message ?? '';
  } catch {
    upstreamMessage = bodyText.slice(0, 200);
  }

  if (status === 401) {
    return {
      status: 401,
      code: 'GROQ_UNAUTHORIZED',
      error: 'Groq rejected the API key (HTTP 401). Verify GROQ_API_KEY in server secrets.',
    };
  }
  if (status === 403) {
    return {
      status: 403,
      code: 'GROQ_FORBIDDEN',
      error: 'Groq denied access for this key or model (HTTP 403). Check organization permissions.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      code: 'GROQ_RATE_LIMIT',
      error: 'Groq rate limit reached (HTTP 429). Wait briefly and try again.',
    };
  }
  if (status >= 500) {
    return {
      status: 502,
      code: 'GROQ_UPSTREAM_ERROR',
      error: `Groq service returned a server error (HTTP ${status}). Try again shortly.`,
    };
  }

  return {
    status,
    code: 'GROQ_REQUEST_FAILED',
    error: upstreamMessage || `Groq request failed with HTTP ${status}.`,
  };
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retries = 1,
  timeoutMs = 30_000
): Promise<globalThis.Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (init.signal) {
      init.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if ((response.status === 429 || response.status >= 500) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (init.signal?.aborted) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Check whether GROQ_API_KEY is configured on server without exposing the key
  app.get('/api/groq/status', (_req: Request, res: Response) => {
    const apiKey = getGroqApiKey();
    res.json({
      configured: Boolean(apiKey),
      endpoint: GROQ_BASE_URL,
      message: apiKey
        ? 'Server-side GROQ_API_KEY is configured.'
        : 'GROQ_API_KEY is not configured. Add GROQ_API_KEY in AI Studio Secrets or your local .env file.',
    });
  });

  // Fetch available Groq models (falls back to curated defaults if key is absent)
  app.get('/api/groq/models', async (_req: Request, res: Response) => {
    const apiKey = getGroqApiKey();
    if (!apiKey) {
      res.json({ source: 'default', models: DEFAULT_GROQ_MODELS });
      return;
    }

    try {
      const upstream = await fetchWithRetry(
        `${GROQ_BASE_URL}/models`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
        },
        1,
        12_000
      );

      if (!upstream.ok) {
        res.json({ source: 'default', models: DEFAULT_GROQ_MODELS });
        return;
      }

      const payload = (await upstream.json()) as { data?: Array<{ id?: string }> };
      const ids = Array.isArray(payload.data)
        ? payload.data
            .map((m) => m.id)
            .filter(
              (id): id is string =>
                typeof id === 'string' &&
                !id.includes('whisper') &&
                !id.includes('orpheus') &&
                !id.includes('prompt-guard') &&
                !id.includes('safeguard')
            )
            .sort((a, b) => {
              if (a === 'qwen/qwen3.8-27b') return -1;
              if (b === 'qwen/qwen3.8-27b') return 1;
              return a.localeCompare(b);
            })
        : [];

      res.json({
        source: 'groq',
        models: ids.length > 0 ? ids : DEFAULT_GROQ_MODELS,
      });
    } catch {
      res.json({ source: 'default', models: DEFAULT_GROQ_MODELS });
    }
  });

  // Test Groq API connectivity
  app.post('/api/groq/test', async (_req: Request, res: Response) => {
    const apiKey = getGroqApiKey();
    if (!apiKey) {
      res.status(400).json({
        ok: false,
        code: 'GROQ_KEY_MISSING',
        error: 'GROQ_API_KEY is missing on the server. Add GROQ_API_KEY to your environment secrets and restart.',
      });
      return;
    }

    try {
      const upstream = await fetchWithRetry(
        `${GROQ_BASE_URL}/models`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
        1,
        12_000
      );

      if (!upstream.ok) {
        const body = await upstream.text();
        const mapped = mapGroqHttpError(upstream.status, body);
        res.status(mapped.status).json({ ok: false, ...mapped });
        return;
      }

      const data = (await upstream.json()) as { data?: Array<{ id?: string }> };
      res.json({
        ok: true,
        modelCount: Array.isArray(data.data) ? data.data.length : 0,
        message: 'Connected to Groq API successfully.',
      });
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'AbortError';
      res.status(504).json({
        ok: false,
        code: isTimeout ? 'GROQ_TIMEOUT' : 'GROQ_NETWORK_ERROR',
        error: isTimeout
          ? 'Connection to Groq timed out.'
          : 'Unable to reach Groq API from server.',
      });
    }
  });

  // Chat completions proxy (supports streaming SSE and non-streaming JSON)
  app.post('/api/groq/chat', async (req: Request, res: Response) => {
    const apiKey = getGroqApiKey();
    if (!apiKey) {
      res.status(400).json({
        code: 'GROQ_KEY_MISSING',
        error:
          'GROQ_API_KEY is missing on the server. Set GROQ_API_KEY in AI Studio Secrets or .env to enable AI Assistant.',
      });
      return;
    }

    const body = req.body as {
      model?: unknown;
      messages?: unknown;
      stream?: unknown;
      temperature?: unknown;
    };

    const model =
      typeof body?.model === 'string' && body.model.trim()
        ? body.model.trim()
        : DEFAULT_GROQ_MODELS[0];

    if (!Array.isArray(body?.messages) || body.messages.length === 0) {
      res.status(400).json({
        code: 'INVALID_REQUEST',
        error: 'A non-empty messages array is required.',
      });
      return;
    }

    const sanitizedMessages = body.messages
      .filter(
        (m): m is { role: 'system' | 'user' | 'assistant'; content: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as { content?: unknown }).content === 'string' &&
          ['system', 'user', 'assistant'].includes(String((m as { role?: unknown }).role))
      )
      .slice(-24);

    if (sanitizedMessages.length === 0) {
      res.status(400).json({
        code: 'INVALID_MESSAGES',
        error: 'No valid messages were supplied.',
      });
      return;
    }

    const wantsStream = Boolean(body?.stream);
    const temperature =
      typeof body?.temperature === 'number' &&
      Number.isFinite(body.temperature) &&
      body.temperature >= 0 &&
      body.temperature <= 1.5
        ? body.temperature
        : 0.35;

    const reqAbort = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) {
        reqAbort.abort();
      }
    });

    try {
      const upstream = await fetchWithRetry(
        `${GROQ_BASE_URL}/chat/completions`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: sanitizedMessages,
            temperature,
            stream: wantsStream,
          }),
          signal: reqAbort.signal,
        },
        wantsStream ? 0 : 1,
        45_000
      );

      if (!upstream.ok) {
        const errBody = await upstream.text();
        const mapped = mapGroqHttpError(upstream.status, errBody);
        res.status(mapped.status).json(mapped);
        return;
      }

      if (wantsStream && upstream.body) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');

        const reader = upstream.body.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              res.write(Buffer.from(value));
            }
          }
        } finally {
          reader.releaseLock();
          if (!res.writableEnded) {
            res.end();
          }
        }
        return;
      }

      const jsonPayload = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = jsonPayload.choices?.[0]?.message?.content ?? '';
      res.json({ content, model });
    } catch (error) {
      if (reqAbort.signal.aborted) {
        if (!res.writableEnded) res.end();
        return;
      }
      const isTimeout = error instanceof Error && error.name === 'AbortError';
      res.status(isTimeout ? 504 : 502).json({
        code: isTimeout ? 'GROQ_TIMEOUT' : 'GROQ_PROXY_ERROR',
        error: isTimeout
          ? 'Groq request timed out after 45 seconds.'
          : 'Failed to communicate with Groq API.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Daylight server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Daylight server:', err);
  process.exit(1);
});
