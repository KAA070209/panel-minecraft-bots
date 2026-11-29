const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface ApiOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...rest,
      credentials: 'include',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(headers as Record<string, string> | undefined)
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server. Periksa NEXT_PUBLIC_API_URL dan coba lagi.',
      0,
      'NETWORK_ERROR'
    );
  }

  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  };
  if (!response.ok) {
    throw new ApiError(
      data.error || `Permintaan gagal (${response.status})`,
      response.status,
      data.code,
      data.retryAfterSeconds
    );
  }
  return data;
}

/** Alias deskriptif untuk `api`, dipakai halaman-halaman dashboard. */
export const apiFetch = api;

export function wsUrl(path: string): string {
  return `${API_URL.replace(/^http/, 'ws')}${path}`;
}

export { API_URL };
