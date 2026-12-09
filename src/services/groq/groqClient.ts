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

export async function fetchGroqStatus(): Promise<GroqStatusResponse> {
  const res = await fetch('/api/groq/status');
  if (!res.ok) {
    throw new Error('Could not check server Groq status.');
  }
  return res.json() as Promise<GroqStatusResponse>;
}

export async function fetchGroqModels(): Promise<GroqModelsResponse> {
  const res = await fetch('/api/groq/models');
  if (!res.ok) {
    return {
      source: 'default',
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    };
  }
  return res.json() as Promise<GroqModelsResponse>;
}

export async function testGroqConnection(): Promise<GroqTestResponse> {
  const res = await fetch('/api/groq/test', { method: 'POST' });
  const data = (await res.json()) as GroqTestResponse;
  return data;
}

export async function streamGroqChat({
  model,
  messages,
  signal,
  onToken,
}: StreamChatOptions): Promise<string> {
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
      let errMsg = `Request failed (${response.status})`;
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson.error) errMsg = errJson.error;
      } catch {
        // Keep generic HTTP error
      }
      throw new Error(errMsg);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !response.body) {
      const json = (await response.json()) as { content?: string };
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

    return accumulated;
  } finally {
    clearTimeout(timer);
  }
}
