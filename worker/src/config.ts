import path from 'node:path';
import os from 'node:os';
import dotenv from 'dotenv';

const workerDir = process.cwd();
const projectRoot = path.resolve(workerDir, '..');
dotenv.config({ path: path.join(workerDir, '.env') });
dotenv.config({ path: path.join(projectRoot, '.env') });

function int(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return !['0', 'false', 'no', 'off'].includes(value.toLowerCase());
}

const workerId = process.env.WORKER_ID || `worker-${os.hostname()}`;
const port = int(process.env.WORKER_PORT || process.env.PORT, 5000);

export const config = {
  workerId,
  workerName: process.env.WORKER_NAME || workerId,
  workerHost: process.env.WORKER_HOST || `http://127.0.0.1:${port}`,
  backendUrl: (process.env.BOT_MANAGER_URL || process.env.BACKEND_URL || 'http://127.0.0.1:4000').replace(/\/+$/, ''),
  workerSecret: process.env.BOT_SECRET || process.env.WORKER_SECRET || 'dev-worker-secret-change-me',
  port,
  maxBots: int(process.env.WORKER_MAX_BOTS, 10),
  heartbeatMs: int(process.env.WORKER_HEARTBEAT_MS, 10000),
  botWorkerDir: path.resolve(process.env.BOT_WORKER_DIR || path.resolve(__dirname, '../../mc-afk-bot')),
  botWorkerEntry: process.env.BOT_WORKER_ENTRY || './index.js',
  botWorkerBedrockEntry: process.env.BOT_WORKER_BEDROCK_ENTRY || './bedrock.js',
  runtimeDir: path.resolve(process.env.WORKER_RUNTIME_DIR || path.resolve(__dirname, '../runtime')),
  dockerEnabled: bool(process.env.WORKER_DOCKER, false),
  dockerImage: process.env.WORKER_DOCKER_IMAGE || 'minebotpanel-bot:latest'
};