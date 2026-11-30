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

function nonNegativeInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

/**
 * Nilai untuk Express `trust proxy`:
 * - `false`/`0`: tidak mempercayai proxy (header X-Forwarded-For diabaikan)
 * - `1`/`true`: percaya satu proxy (default untuk deploy di balik reverse proxy)
 * - angka lain: jumlah hop proxy
 * - IP/CIDR atau daftar dipisah koma: whitelist proxy
 */
function trustProxy(value: string | undefined): boolean | number | string {
  if (value === undefined || value.trim() === '') return 1;
  const trimmed = value.trim();
  const normalized = trimmed.toLowerCase();
  if (['false', '0', 'off', 'none'].includes(normalized)) return false;
  if (['true', '1'].includes(normalized)) return 1;
  const hops = Number(trimmed);
  if (Number.isInteger(hops) && hops > 0) return hops;
  return trimmed;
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
  trustProxy: trustProxy(process.env.TRUST_PROXY),
  databaseUrl,
  isPostgres: /^postgres(ql)?:\/\//i.test(rawDatabaseUrl),
  botEncryptionKey: process.env.BOT_ENCRYPTION_KEY || process.env.JWT_SECRET || 'dev-only-secret-change-me',
  botWorkerDir: resolveFromRoot(process.env.BOT_WORKER_DIR, './mc-afk-bot'),
  botWorkerEntry: process.env.BOT_WORKER_ENTRY || './index.js',
  botControlPortStart: int(process.env.BOT_CONTROL_PORT_START, 8790),
  botRuntimeDir: resolveFromBackend(process.env.BOT_RUNTIME_DIR, './runtime'),
  restoreBotsOnBoot: bool(process.env.RESTORE_BOTS_ON_BOOT, true),
  maxLogsPerBot: int(process.env.MAX_LOGS_PER_BOT, 1000),
  /** Interval pembersihan otomatis log bot dalam ms (default: 1 jam). */
  logCleanupIntervalMs: int(process.env.LOG_CLEANUP_INTERVAL_MS, 3_600_000),
  /** Hapus log bot yang lebih tua dari durasi ini dalam ms. 0 = hapus semua log. */
  botLogRetentionMs: nonNegativeInt(process.env.BOT_LOG_RETENTION_MS, 3_600_000),
  cookieName: 'mbp_token',
  backendDir,
  projectRoot,
  duitkuMerchantCode: process.env.DUITKU_MERCHANT_CODE || '',
  duitkuApiKey: process.env.DUITKU_API_KEY || '',
  duitkuEnv: (process.env.DUITKU_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox',
  duitkuCallbackUrl: process.env.DUITKU_CALLBACK_URL || '',
  duitkuReturnUrl: process.env.DUITKU_RETURN_URL || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  /** OAuth Discord untuk login panel (client secret hanya dipakai backend). */
  discordClientId: process.env.DISCORD_CLIENT_ID || '',
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET || '',
  discordRedirectUri: process.env.DISCORD_REDIRECT_URI || '',
  discordEnabled: Boolean(
    process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET && process.env.DISCORD_REDIRECT_URI
  ),
  paymentEnabled: Boolean(process.env.DUITKU_MERCHANT_CODE && process.env.DUITKU_API_KEY),
  workerSecret: process.env.WORKER_SECRET || 'dev-worker-secret-change-me',
  workerHeartbeatTimeoutMs: int(process.env.WORKER_HEARTBEAT_TIMEOUT_MS, 30000),
  workerSchedulerQueueMs: int(process.env.WORKER_SCHEDULER_QUEUE_MS, 5000),
  resendApiKey: process.env.RESEND_API_KEY || '',
  resendFrom: process.env.RESEND_FROM || '',
  resendApiUrl: process.env.RESEND_API_URL || 'https://api.resend.com/emails',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: int(process.env.SMTP_PORT, 587),
  smtpTimeoutMs: int(process.env.SMTP_TIMEOUT_MS, 8_000),
  smtpSecure: bool(process.env.SMTP_SECURE, false),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'MineBotPanel <no-reply@minebotpanel.local>',
  smtpDkimDomain: process.env.SMTP_DKIM_DOMAIN || '',
  smtpDkimSelector: process.env.SMTP_DKIM_SELECTOR || '',
  smtpDkimPrivateKey: process.env.SMTP_DKIM_PRIVATE_KEY || '',
  mailUnsubscribeUrl: process.env.MAIL_UNSUBSCRIBE_URL || '',
  otpExpiresMinutes: int(process.env.OTP_EXPIRES_MINUTES, 10),
  otpLogOnSmtpError: bool(process.env.OTP_LOG_ON_SMTP_ERROR, false),
  /** Permintaan persetujuan login dari IP baru kedaluwarsa setelah menit ini. */
  loginApprovalExpiresMinutes: int(process.env.LOGIN_APPROVAL_EXPIRES_MINUTES, 10),
  /** Jeda minimum sebelum notifikasi persetujuan yang sama dikirim ulang. */
  loginApprovalResendCooldownSeconds: int(process.env.LOGIN_APPROVAL_RESEND_COOLDOWN_SECONDS, 60),
  /** Batas permintaan persetujuan aktif per user (anti spam email). */
  loginApprovalMaxPending: int(process.env.LOGIN_APPROVAL_MAX_PENDING, 5),
  appName: process.env.APP_NAME || 'MineBotPanel'
};

export type Env = typeof env;
