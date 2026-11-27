export interface ControlResponse {
  ok?: boolean;
  command?: string;
  targets?: string[];
  results?: Array<{ name: string; ok: boolean; lines: string[] }>;
  error?: string;
  [key: string]: unknown;
}

export async function controlRequest(
  port: number,
  token: string,
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown
): Promise<ControlResponse> {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(6000)
  });
  const data = (await response.json().catch(() => ({}))) as ControlResponse;
  if (!response.ok) throw new Error(data.error || `Worker merespons ${response.status}`);
  return data;
}

export function parseStatusLines(lines: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of lines || []) {
    const match = String(line).match(/^\s*([^:]+?)\s*:\s*(.*)$/);
    if (match) result[match[1].trim().toLowerCase()] = match[2].trim();
  }
  return result;
}

export function parseUptime(value: string | undefined): number {
  if (!value || /^n\/a$/i.test(value)) return 0;
  let ms = 0;
  const patterns: Array<[RegExp, number]> = [
    [/(\d+)\s*d/i, 86400000],
    [/(\d+)\s*h/i, 3600000],
    [/(\d+)\s*m(?!s)/i, 60000],
    [/(\d+)\s*s/i, 1000]
  ];
  for (const [regex, multiplier] of patterns) {
    const match = value.match(regex);
    if (match) ms += Number(match[1]) * multiplier;
  }
  return ms;
}
