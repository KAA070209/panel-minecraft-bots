import type { WorkerRecord } from '../types';
import { env } from '../config/env';

export interface WorkerApiResponse {
  ok?: boolean;
  error?: string;
  code?: string;
  status?: string;
  containerId?: string | null;
  detail?: Record<string, unknown>;
  logs?: Array<{ level: string; message: string; createdAt?: string }>;
  [key: string]: unknown;
}

function workerBaseUrl(worker: WorkerRecord): string {
  const raw = String(worker.host || '').trim();
  if (!raw) throw new Error(`Worker ${worker.id} tidak memiliki host`);
  if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
  return `http://${raw.replace(/\/+$/, '')}`;
}

async function workerFetch(worker: WorkerRecord, path: string, init?: RequestInit): Promise<WorkerApiResponse> {
  const url = `${workerBaseUrl(worker)}${path}`;
  const secret = worker.secretHash || env.workerSecret;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
        'x-worker-id': worker.id,
        'x-worker-secret': secret,
        ...(init?.headers || {})
      },
      signal: init?.signal ?? AbortSignal.timeout(15000)
    });
  } catch (error) {
    const err = error as Error;
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw new Error(`Worker ${worker.id} timeout merespons ${path}`);
    }
    throw new Error(`Worker ${worker.id} tidak dapat dihubungi: ${err.message}`);
  }
  const data = (await response.json().catch(() => ({}))) as WorkerApiResponse;
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        `Worker ${worker.id} menolak autentikasi (401). Pastikan WORKER_SECRET/BOT_SECRET di backend dan worker sama, lalu redeploy/restart worker.`
      );
    }
    if (response.status === 404) {
      throw new Error(
        `Worker ${worker.id} merespons 404 untuk ${path}. Pastikan worker.host mengarah ke service worker yang benar (bukan backend) dan worker sudah deploy versi terbaru.`
      );
    }
    throw new Error(data.error || `Worker ${worker.id} merespons ${response.status} untuk ${path}`);
  }
  return data;
}

export async function workerStartBot(worker: WorkerRecord, payload: Record<string, unknown>) {
  return workerFetch(worker, '/internal/bots/start', { method: 'POST', body: JSON.stringify(payload) });
}

export async function workerStopBot(worker: WorkerRecord, botId: string, reason?: string) {
  return workerFetch(worker, `/internal/bots/${encodeURIComponent(botId)}/stop`, {
    method: 'POST',
    body: JSON.stringify({ reason })
  });
}

export async function workerRestartBot(worker: WorkerRecord, botId: string, payload: Record<string, unknown> = {}) {
  return workerFetch(worker, `/internal/bots/${encodeURIComponent(botId)}/restart`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function workerCommand(worker: WorkerRecord, botId: string, line: string) {
  return workerFetch(worker, `/internal/bots/${encodeURIComponent(botId)}/command`, {
    method: 'POST',
    body: JSON.stringify({ line })
  });
}

export async function workerBotStatus(worker: WorkerRecord, botId: string) {
  return workerFetch(worker, `/internal/bots/${encodeURIComponent(botId)}/status`);
}

export async function workerHealth(worker: WorkerRecord) {
  return workerFetch(worker, '/health');
}