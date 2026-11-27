import path from 'node:path';
import dotenv from 'dotenv';

const backendDir = path.resolve(__dirname, '../..');
const projectRoot = path.resolve(backendDir, '..');

dotenv.config({ path: path.join(projectRoot, '.env') });
dotenv.config({ path: path.join(backendDir, '.env') });

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return !['0', 'false', 'no', 'off'].includes(value.toLowerCase());
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

const rawDatabaseUrl = process.env.DATABASE_URL || 'file:./data/minebotpanel.db';
const databaseUrl = /^file:/i.test(rawDatabaseUrl)
  ? `file:${path.resolve(backendDir, rawDatabaseUrl.replace(/^file:/i, '') || './data/minebotpanel.db')}`
  : rawDatabaseUrl;

function resolveFromRoot(value: string | undefined, fallback: string): string {
  const target = value || fallback;
  return path.isAbsolute(target) ? target : path.resolve(projectRoot, target);
}

function resolveFromBackend(value: string | undefined, fallback: string): string {
  const target = value || fallback;
  return path.isAbsolute(target) ? target : path.resolve(backendDir, target);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: int(process.env.PORT, 4000),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  databaseUrl,
  isPostgres: /^postgres(ql)?:\/\//i.test(rawDatabaseUrl),
  botEncryptionKey: process.env.BOT_ENCRYPTION_KEY || process.env.JWT_SECRET || 'dev-only-secret-change-me',
  botWorkerDir: resolveFromRoot(process.env.BOT_WORKER_DIR, './mc-afk-bot'),
  botWorkerEntry: process.env.BOT_WORKER_ENTRY || './index.js',
  botControlPortStart: int(process.env.BOT_CONTROL_PORT_START, 8790),
  botRuntimeDir: resolveFromBackend(process.env.BOT_RUNTIME_DIR, './runtime'),
  restoreBotsOnBoot: bool(process.env.RESTORE_BOTS_ON_BOOT, true),
  maxLogsPerBot: int(process.env.MAX_LOGS_PER_BOT, 1000),
  cookieName: 'mbp_token',
  backendDir,
  projectRoot
};

export type Env = typeof env;
