import { config } from './config';

async function request(path: string, init?: RequestInit) {
  const url = `${config.backendUrl}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.workerSecret}`,
      'x-worker-id': config.workerId,
      ...(init?.headers || {})
    },
    signal: init?.signal ?? AbortSignal.timeout(10000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as any)?.error || `Backend ${res.status}`;
    throw new Error(message);
  }
  return data;
}

export async function registerWorker() {
  return request('/api/workers/register', {
    method: 'POST',
    body: JSON.stringify({
      id: config.workerId,
      name: config.workerName,
      host: config.workerHost,
      maxBots: config.maxBots
    })
  });
}

export async function sendHeartbeat(payload: Record<string, unknown>) {
  return request('/api/workers/heartbeat', {
    method: 'POST',
    body: JSON.stringify({ workerId: config.workerId, ...payload })
  });
}

export async function reportStatus(botId: string, payload: Record<string, unknown>) {
  return request(`/api/workers/bots/${encodeURIComponent(botId)}/status`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function reportLog(botId: string, level: string, message: string) {
  return request(`/api/workers/bots/${encodeURIComponent(botId)}/log`, {
    method: 'POST',
    body: JSON.stringify({ level, message, createdAt: new Date().toISOString() })
  });
}