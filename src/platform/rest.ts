export interface RestOptions {
  token?: string;
  baseUrl?: string;
}

export class RestClient {
  token: string | null = null;
  baseUrl: string;

  constructor(options: RestOptions = {}) {
    this.token = options.token ?? null;
    this.baseUrl = options.baseUrl ?? 'https://api.fluxer.app/v1';
  }

  setToken(token: string) { this.token = token; }

  async request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    const url = path.startsWith('http') ? path : `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bot ${this.token}`;
    let payload: RequestInit['body'];
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(url, { method, headers, body: payload });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) {
      const err = new Error((data as any)?.message ?? `HTTP ${res.status}`);
      (err as any).status = res.status;
      (err as any).data = data;
      throw err;
    }
    return data as T;
  }

  get<T = unknown>(path: string) { return this.request<T>('GET', path); }
  post<T = unknown>(path: string, body?: unknown) { return this.request<T>('POST', path, body); }
  patch<T = unknown>(path: string, body?: unknown) { return this.request<T>('PATCH', path, body); }
  put<T = unknown>(path: string, body?: unknown) { return this.request<T>('PUT', path, body); }
  delete<T = unknown>(path: string, body?: unknown) { return this.request<T>('DELETE', path, body); }
}
