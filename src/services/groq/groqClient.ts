import { isTauriRuntime } from '../platform/runtime';
import { createId } from '../../utils/id';

export interface GroqStatusResponse {
  configured: boolean;
  endpoint: string;
  message: string;
}

export interface GroqModelsResponse {
  source: 'groq' | 'default';
  models: string[];
}

export interface GroqTestResponse {
  ok: boolean;
  modelCount?: number;
  code?: string;
  message?: string;
  error?: string;
}

export interface GroqChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamChatOptions {
  model: string;
  messages: GroqChatMessageInput[];
  signal?: AbortSignal;
  onToken: (accumulatedText: string) => void;
}

const DEFAULT_MODELS = [
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
];

async function safeParseJson<T>(res: Response): Promise<T | null> {
  const raw = await res.text();
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function fetchGroqStatus(): Promise<GroqStatusResponse> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<GroqStatusResponse>('groq_status');
  }

  const res = await fetch('/api/groq/status');
  const parsed = await safeParseJson<GroqStatusResponse>(res);
  if (!res.ok || !parsed) {
    throw new Error('Could not check server Groq status.');
  }
  return parsed;
}

export async function fetchGroqModels(): Promise<GroqModelsResponse> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<GroqModelsResponse>('groq_models');
  }

  try {
    const res = await fetch('/api/groq/models');
    const parsed = await safeParseJson<GroqModelsResponse>(res);
    if (!res.ok || !parsed || !Array.isArray(parsed.models) || parsed.models.length === 0) {
      return { source: 'default', models: DEFAULT_MODELS };
    }
    return parsed;
  } catch {
    return { source: 'default', models: DEFAULT_MODELS };
  }
}

export async function testGroqConnection(): Promise<GroqTestResponse> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<GroqTestResponse>('groq_test_connection');
  }

  const res = await fetch('/api/groq/test', { method: 'POST' });
  const parsed = await safeParseJson<GroqTestResponse>(res);
  if (!parsed) {
    return {
      ok: false,
      error: `Server returned an empty response (HTTP ${res.status}).`,
    };
  }
  return parsed;
}

export async function saveDesktopGroqApiKey(apiKey: string): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error('Credential vault is only available in the Windows desktop build.');
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('groq_set_api_key', { apiKey });
}

export async function deleteDesktopGroqApiKey(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('groq_delete_api_key');
}

export async function streamGroqChat({
  model,
  messages,
  signal,
  onToken,
}: StreamChatOptions): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const { listen } = await import('@tauri-apps/api/event');
    const requestId = createId('groq');

    const unlisten = await listen<{
      requestId: string;
      delta?: string | null;
      error?: string | null;
    }>('groq-chat-delta', (event) => {
      if (event.payload.requestId === requestId && event.payload.delta) {
        onToken(event.payload.delta);
      }
    });

    const abortHandler = () => {
      void invoke('groq_cancel_chat', { requestId });
    };

    if (signal) {
      if (signal.aborted) {
        unlisten();
        throw new DOMException('Aborted', 'AbortError');
      }
      signal.addEventListener('abort', abortHandler, { once: true });
    }

    try {
      const fullText = await invoke<string>('groq_chat_stream', {
        requestId,
        model,
        messages,
      });
      return fullText;
    } catch (err) {
      if (String(err) === 'ABORTED' || signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      throw new Error(typeof err === 'string' ? err : 'Groq desktop request failed.');
    } finally {
      unlisten();
      if (signal) {
        signal.removeEventListener('abort', abortHandler);
      }
    }
  }

  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(), 50_000);

  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', () => timeoutController.abort(), { once: true });
  }

  try {
    const response = await fetch('/api/groq/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true }),
      signal: timeoutController.signal,
    });

    if (!response.ok) {
      const errJson = await safeParseJson<{ error?: string }>(response);
      throw new Error(errJson?.error || `Request failed (HTTP ${response.status}).`);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      const json = await safeParseJson<{ content?: string; error?: string }>(response);
      if (!json) {
        throw new Error('Groq proxy returned an empty response. Check server logs and GROQ_API_KEY.');
      }
      if (json.error) {
        throw new Error(json.error);
      }
      const text = json.content ?? '';
      onToken(text);
      return text;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const dataPart = line.slice(5).trim();
        if (dataPart === '[DONE]') continue;

        try {
          const parsed = JSON.parse(dataPart) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            accumulated += delta;
            onToken(accumulated);
          }
        } catch {
          // Ignore partial SSE chunk
        }
      }
    }

    if (!accumulated.trim()) {
      throw new Error('Groq returned an empty completion. Please try again or check selected model.');
    }

    return accumulated;
  } finally {
    clearTimeout(timer);
  }
}
