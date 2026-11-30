import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Pool } from 'pg';
import { env } from '../config/env';
import { badRequest, conflict, notFound } from '../lib/errors';
import { normalizeIpEntry } from '../lib/ip';
import { DEFAULT_PLAN } from '../lib/plans';
import type {
  AdminOverview,
  AuthMode,
  BotLogRecord,
  BotRecord,
  BotStatus,
  BotStatusDetail,
  DashboardStats,
  EmailVerificationOtpRecord,
  LoginApprovalRecord,
  LoginApprovalStatus,
  MinecraftEdition,
  OrderRecord,
  OrderStatus,
  PendingRegistrationRecord,
  Role,
  ServerRecord,
  SystemLogRecord,
  UserRecord,
  WorkerRecord,
  WorkerStatus,
  ProxyPoolRecord
} from '../types';

type Row = Record<string, unknown>;

function normalizeEdition(value: unknown): MinecraftEdition {
  return String(value ?? '').toLowerCase() === 'bedrock' ? 'bedrock' : 'java';
}

let sqlite: DatabaseSync | null = null;
let pool: Pool | null = null;

function toSqlParams(params: unknown[]): unknown[] {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value !== null && typeof value === 'object') return JSON.stringify(value);
    return value;
  });
}

function dollarize(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function query(sql: string, params: unknown[] = []): Promise<Row[]> {
  if (pool) {
    const result = await pool.query(dollarize(sql), toSqlParams(params));
    return result.rows as Row[];
  }
  if (!sqlite) throw new Error('Database belum diinisialisasi');
  const statement = sqlite.prepare(sql);
  return statement.all(...(toSqlParams(params) as never[])) as Row[];
}

async function exec(sql: string, params: unknown[] = []): Promise<void> {
  if (pool) {
    await pool.query(dollarize(sql), toSqlParams(params));
    return;
  }
  if (!sqlite) throw new Error('Database belum diinisialisasi');
  sqlite.prepare(sql).run(...(toSqlParams(params) as never[]));
}

async function execCount(sql: string, params: unknown[] = []): Promise<number> {
  if (pool) {
    const result = await pool.query(dollarize(sql), toSqlParams(params));
    return result.rowCount ?? 0;
  }
  if (!sqlite) throw new Error('Database belum diinisialisasi');
  return num(sqlite.prepare(sql).run(...(toSqlParams(params) as never[])).changes);
}

const str = (value: unknown, fallback = ''): string => (value === null || value === undefined ? fallback : String(value));
const num = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const bool = (value: unknown): boolean => value === true || value === 1 || value === '1';
const json = <T>(value: unknown, fallback: T): T => {
  if (!value) return fallback;
  if (typeof value === 'object') return value as T;
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return fallback;
  }
};

function mapUser(row: Row): UserRecord {
  return {
    id: str(row.id),
    name: str(row.name),
    email: str(row.email),
    passwordHash: str(row.password_hash),
    role: (str(row.role, 'USER') as Role) === 'ADMIN' ? 'ADMIN' : 'USER',
    plan: str(row.plan, DEFAULT_PLAN.id),
    botLimit: num(row.bot_limit, DEFAULT_PLAN.botLimit),
    planSelected: bool(row.plan_selected),
    active: bool(row.active),
    notificationEnabled: bool(row.notification_enabled),
    emailVerified: bool(row.email_verified),
    emailVerifiedAt: row.email_verified_at ? str(row.email_verified_at) : null,
    sessionVersion: num(row.session_version, 0),
    allowedIps: json<string[]>(row.allowed_ips, []).filter((ip): ip is string => typeof ip === 'string'),
    lastIp: row.last_ip ? str(row.last_ip) : null,
    discordId: row.discord_id ? str(row.discord_id) : null,
    proxyEnabled: bool(row.proxy_enabled),
    proxyType: str(row.proxy_type, 'socks5') === 'socks4' ? 'socks4' : 'socks5',
    proxyHost: row.proxy_host ? str(row.proxy_host) : null,
    proxyPort: row.proxy_port === null || row.proxy_port === undefined ? null : num(row.proxy_port),
    proxyUsername: row.proxy_username ? str(row.proxy_username) : null,
    proxyPasswordCipher: row.proxy_password_cipher ? str(row.proxy_password_cipher) : null,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapEmailVerificationOtp(row: Row): EmailVerificationOtpRecord {
  const purpose = str(row.purpose, 'EMAIL_VERIFICATION');
  return {
    id: str(row.id),
    userId: str(row.user_id),
    email: str(row.email),
    codeHash: str(row.code_hash),
    purpose: purpose === 'PASSWORD_RESET' ? 'PASSWORD_RESET' : 'EMAIL_VERIFICATION',
    expiresAt: str(row.expires_at),
    consumedAt: row.consumed_at ? str(row.consumed_at) : null,
    attempts: num(row.attempts),
    createdAt: str(row.created_at)
  };
}

function mapPendingRegistration(row: Row): PendingRegistrationRecord {
  return {
    id: str(row.id),
    name: str(row.name),
    email: str(row.email),
    passwordHash: str(row.password_hash),
    codeHash: str(row.code_hash),
    expiresAt: str(row.expires_at),
    attempts: num(row.attempts),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapLoginApproval(row: Row): LoginApprovalRecord {
  const status = str(row.status, 'PENDING');
  const normalizedStatus: LoginApprovalStatus =
    status === 'APPROVED' || status === 'DENIED' || status === 'EXPIRED' || status === 'CONSUMED'
      ? status
      : 'PENDING';
  const reason = str(row.reason, 'LOGIN') === 'SESSION' ? 'SESSION' : 'LOGIN';
  const resolvedBy = str(row.resolved_by);
  return {
    id: str(row.id),
    userId: str(row.user_id),
    ip: str(row.ip),
    userAgent: row.user_agent ? str(row.user_agent) : null,
    reason,
    tokenHash: str(row.token_hash),
    tokenCipher: row.token_cipher ? str(row.token_cipher) : null,
    status: normalizedStatus,
    resolvedAt: row.resolved_at ? str(row.resolved_at) : null,
    resolvedBy: resolvedBy === 'EMAIL' || resolvedBy === 'DASHBOARD' ? resolvedBy : null,
    expiresAt: str(row.expires_at),
    notifiedAt: str(row.notified_at, str(row.created_at)),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapServer(row: Row): ServerRecord {
  return {
    id: str(row.id),
    userId: str(row.user_id),
    name: str(row.name),
    host: str(row.host),
    port: num(row.port, 25565),
    edition: normalizeEdition(row.edition),
    minecraftVersion: str(row.minecraft_version, '1.21.1'),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapProxyPool(row: Row): ProxyPoolRecord {
  return {
    id: str(row.id),
    type: str(row.type, 'socks5') === 'socks4' ? 'socks4' : 'socks5',
    host: str(row.host),
    port: num(row.port),
    username: row.username ? str(row.username) : null,
    passwordCipher: row.password_cipher ? str(row.password_cipher) : null,
    note: row.note ? str(row.note) : null,
    enabled: bool(row.enabled),
    assignedUserId: row.assigned_user_id ? str(row.assigned_user_id) : null,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapWorker(row: Row): WorkerRecord {
  const status = str(row.status, 'OFFLINE').toUpperCase();
  const normalized: WorkerStatus =
    status === 'ONLINE' || status === 'BUSY' || status === 'DRAINING' || status === 'ERROR' ? status : 'OFFLINE';
  return {
    id: str(row.id),
    userId: row.user_id ? str(row.user_id) : null,
    name: str(row.name),
    status: normalized,
    host: str(row.host),
    secretHash: row.secret_hash ? str(row.secret_hash) : null,
    maxBots: num(row.max_bots, 10),
    activeBots: num(row.active_bots),
    cpuUsage: num(row.cpu_usage),
    memoryUsage: num(row.memory_usage),
    lastHeartbeat: row.last_heartbeat ? str(row.last_heartbeat) : null,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapBot(row: Row): BotRecord {
  return {
    id: str(row.id),
    userId: str(row.user_id),
    name: str(row.name),
    serverId: row.server_id ? str(row.server_id) : null,
    workerId: row.worker_id ? str(row.worker_id) : null,
    containerId: row.container_id ? str(row.container_id) : null,
    host: str(row.host),
    port: num(row.port, 25565),
    edition: normalizeEdition(row.edition),
    minecraftVersion: str(row.minecraft_version, '1.21.1'),
    authMode: (str(row.auth_mode, 'offline') as AuthMode) === 'microsoft' ? 'microsoft' : 'offline',
    username: str(row.username),
    passwordCipher: row.password_cipher ? str(row.password_cipher) : null,
    status: str(row.status, 'CREATED') as BotStatus,
    statusDetail: json<BotStatusDetail>(row.status_detail, {}),
    pid: row.pid === null || row.pid === undefined ? null : num(row.pid),
    controlPort: row.control_port === null || row.control_port === undefined ? null : num(row.control_port),
    controlToken: row.control_token ? str(row.control_token) : null,
    startedAt: row.started_at ? str(row.started_at) : null,
    totalUptimeMs: num(row.total_uptime_ms),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

function mapLog(row: Row): BotLogRecord {
  return {
    id: str(row.id),
    botId: str(row.bot_id),
    level: str(row.level, 'INFO'),
    message: str(row.message),
    createdAt: str(row.created_at)
  };
}

function mapSystemLog(row: Row): SystemLogRecord {
  return {
    id: str(row.id),
    level: str(row.level, 'INFO'),
    message: str(row.message),
    meta: json<Record<string, unknown>>(row.meta, {}),
    createdAt: str(row.created_at)
  };
}

function mapOrder(row: Row): OrderRecord {
  const status = str(row.status, 'PENDING');
  const normalizedStatus: OrderStatus =
    status === 'PAID' || status === 'FAILED' || status === 'CANCELLED' || status === 'EXPIRED'
      ? status
      : 'PENDING';
  return {
    id: str(row.id),
    userId: str(row.user_id),
    plan: str(row.plan),
    amount: num(row.amount, 0),
    status: normalizedStatus,
    paymentMethod: row.payment_method ? str(row.payment_method) : null,
    paymentReference: row.payment_reference ? str(row.payment_reference) : null,
    paymentUrl: row.payment_url ? str(row.payment_url) : null,
    qrString: row.qr_string ? str(row.qr_string) : null,
    vaNumber: row.va_number ? str(row.va_number) : null,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at)
  };
}

async function buildUpdate(
  table: string,
  id: string,
  patch: Record<string, unknown>,
  allowed: string[]
): Promise<boolean> {
  const keys = allowed.filter((key) => Object.prototype.hasOwnProperty.call(patch, key));
  if (!keys.length) return false;
  const assignments = keys.map((key) => `${key} = ?`).join(', ');
  const values = keys.map((key) => patch[key]);
  await exec(`UPDATE ${table} SET ${assignments}, updated_at = ? WHERE id = ?`, [
    ...values,
    new Date().toISOString(),
    id
  ]);
  return true;
}

/**
 * Database lama dibuat sebelum fitur pilih paket. Baris yang sudah ada
 * dianggap sudah memilih paket; user baru tetap harus memilih (default 0).
 */
async function migratePlanSelection(): Promise<void> {
  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (!table.rows.length) return;
    const column = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'plan_selected' LIMIT 1"
    );
    if (column.rows.length) return;
    await pool.query('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 0');
    await pool.query('UPDATE users SET plan_selected = 1');
    return;
  }
  if (!sqlite) return;
  const columns = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (columns.some((column) => column.name === 'plan_selected')) return;
  sqlite.exec('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 0');
  sqlite.exec('UPDATE users SET plan_selected = 1');
}

async function migrateEmailVerification(): Promise<void> {
  const otpSchema = `
    CREATE TABLE IF NOT EXISTS email_verification_otps (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT 'EMAIL_VERIFICATION',
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;
  const otpIdxUser = 'CREATE INDEX IF NOT EXISTS idx_email_otps_user ON email_verification_otps(user_id, created_at)';
  const otpIdxEmail = 'CREATE INDEX IF NOT EXISTS idx_email_otps_email ON email_verification_otps(email)';

  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (table.rows.length) {
      const col = await pool.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'email_verified' LIMIT 1"
      );
      if (!col.rows.length) {
        await pool.query('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
        await pool.query('ALTER TABLE users ADD COLUMN email_verified_at TEXT');
        await pool.query('UPDATE users SET email_verified = 1, email_verified_at = created_at');
      }
    }
    await pool.query(otpSchema);
    const otpPurpose = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'email_verification_otps' AND column_name = 'purpose' LIMIT 1"
    );
    if (!otpPurpose.rows.length) {
      await pool.query("ALTER TABLE email_verification_otps ADD COLUMN purpose TEXT NOT NULL DEFAULT 'EMAIL_VERIFICATION'");
    }
    await pool.query(otpIdxUser);
    await pool.query(otpIdxEmail);
    return;
  }

  if (!sqlite) return;
  const columns = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'email_verified')) {
    sqlite.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
    sqlite.exec('ALTER TABLE users ADD COLUMN email_verified_at TEXT');
    sqlite.exec('UPDATE users SET email_verified = 1, email_verified_at = created_at');
  }
  sqlite.exec(`${otpSchema}; ${otpIdxUser}; ${otpIdxEmail}`);
  const otpCols = sqlite.prepare('PRAGMA table_info(email_verification_otps)').all() as Array<{ name: string }>;
  if (!otpCols.some((column) => column.name === 'purpose')) {
    sqlite.exec("ALTER TABLE email_verification_otps ADD COLUMN purpose TEXT NOT NULL DEFAULT 'EMAIL_VERIFICATION'");
  }
}

/**
 * Versi sesi dipakai untuk membatalkan JWT lama saat logout. Token yang
 * dibuat sebelum kolom ini ada dianggap versi 0 (masih berlaku sampai logout).
 */
async function migrateSessionVersion(): Promise<void> {
  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (!table.rows.length) return;
    const column = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'session_version' LIMIT 1"
    );
    if (!column.rows.length) {
      await pool.query('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
    }
    return;
  }
  if (!sqlite) return;
  const columns = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'session_version')) {
    sqlite.exec('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
  }
}

/** Whitelist IP per user. Kosong = semua IP diizinkan. */
async function migrateAllowedIps(): Promise<void> {
  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (!table.rows.length) return;
    const column = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'allowed_ips' LIMIT 1"
    );
    if (!column.rows.length) {
      await pool.query("ALTER TABLE users ADD COLUMN allowed_ips TEXT NOT NULL DEFAULT '[]'");
    }
    return;
  }
  if (!sqlite) return;
  const columns = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'allowed_ips')) {
    sqlite.exec("ALTER TABLE users ADD COLUMN allowed_ips TEXT NOT NULL DEFAULT '[]'");
  }
}

/** IP terakhir user yang terdeteksi (untuk admin). */
async function migrateLastIp(): Promise<void> {
  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (!table.rows.length) return;
    const column = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'last_ip' LIMIT 1"
    );
    if (!column.rows.length) {
      await pool.query('ALTER TABLE users ADD COLUMN last_ip TEXT');
    }
    return;
  }
  if (!sqlite) return;
  const columns = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'last_ip')) {
    sqlite.exec('ALTER TABLE users ADD COLUMN last_ip TEXT');
  }
}

/** Login Discord: kolom id Discord dan indeks unik untuk database lama. */
async function migrateDiscordLogin(): Promise<void> {
  const discordIndex = 'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_discord_id ON users(discord_id) WHERE discord_id IS NOT NULL';
  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (!table.rows.length) return;
    const column = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'discord_id' LIMIT 1"
    );
    if (!column.rows.length) await pool.query('ALTER TABLE users ADD COLUMN discord_id TEXT');
    await pool.query(discordIndex);
    return;
  }
  if (!sqlite) return;
  const columns = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'discord_id')) {
    sqlite.exec('ALTER TABLE users ADD COLUMN discord_id TEXT');
  }
  sqlite.exec(discordIndex);
}

/** Proxy per user untuk koneksi bot ke server Minecraft. */
async function migrateProxyConfig(): Promise<void> {
  const columns = [
    { name: 'proxy_enabled', sql: 'ALTER TABLE users ADD COLUMN proxy_enabled INTEGER NOT NULL DEFAULT 0' },
    { name: 'proxy_type', sql: "ALTER TABLE users ADD COLUMN proxy_type TEXT NOT NULL DEFAULT 'socks5'" },
    { name: 'proxy_host', sql: 'ALTER TABLE users ADD COLUMN proxy_host TEXT' },
    { name: 'proxy_port', sql: 'ALTER TABLE users ADD COLUMN proxy_port INTEGER' },
    { name: 'proxy_username', sql: 'ALTER TABLE users ADD COLUMN proxy_username TEXT' },
    { name: 'proxy_password_cipher', sql: 'ALTER TABLE users ADD COLUMN proxy_password_cipher TEXT' }
  ];

  if (pool) {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    if (!table.rows.length) return;
    for (const column of columns) {
      const exists = await pool.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = $1 LIMIT 1",
        [column.name]
      );
      if (!exists.rows.length) await pool.query(column.sql);
    }
    return;
  }
  if (!sqlite) return;
  const existing = sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  for (const column of columns) {
    if (!existing.some((item) => item.name === column.name)) sqlite.exec(column.sql);
  }
}

/** Tabel pendaftaran pending dipakai sebelum user dibuat setelah verifikasi OTP. */
async function migratePendingRegistrations(): Promise<void> {
  const schema = `
    CREATE TABLE IF NOT EXISTS pending_registrations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `;
  const emailIndex = 'CREATE INDEX IF NOT EXISTS idx_pending_registrations_email ON pending_registrations(email)';

  if (pool) {
    await pool.query(schema);
    await pool.query(emailIndex);
    return;
  }
  if (!sqlite) return;
  sqlite.exec(`${schema}; ${emailIndex}`);
}

/** Permintaan persetujuan login dari IP baru (menggantikan blokir IP). */
async function migrateLoginApprovals(): Promise<void> {
  const schema = `
    CREATE TABLE IF NOT EXISTS login_approvals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      ip TEXT NOT NULL,
      user_agent TEXT,
      reason TEXT NOT NULL DEFAULT 'LOGIN',
      token_hash TEXT NOT NULL,
      token_cipher TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      resolved_at TEXT,
      resolved_by TEXT,
      expires_at TEXT NOT NULL,
      notified_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_login_approvals_user ON login_approvals(user_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_login_approvals_status ON login_approvals(status, expires_at)',
    'CREATE INDEX IF NOT EXISTS idx_login_approvals_token ON login_approvals(token_hash)'
  ];

  if (pool) {
    await pool.query(schema);
    for (const index of indexes) await pool.query(index);
    return;
  }
  if (!sqlite) return;
  sqlite.exec(`${schema}; ${indexes.join('; ')}`);
}

/**
 * Tabel orders dipakai untuk antrian / riwayat pembayaran paket sebelum
 * paket dipilih. Tabel baru (CREATE TABLE IF NOT EXISTS) aman dijalankan ulang.
 */
async function migrateOrders(): Promise<void> {
  const ordersSchema = `
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING',
      payment_method TEXT,
      payment_reference TEXT,
      payment_url TEXT,
      qr_string TEXT,
      va_number TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `;
  const ordersIndexUser = 'CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id)';
  const ordersIndexStatus = 'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)';
  if (pool) {
    await pool.query(ordersSchema);
    await pool.query(ordersIndexUser);
    await pool.query(ordersIndexStatus);
    return;
  }
  if (!sqlite) return;
  sqlite.exec(`${ordersSchema}; ${ordersIndexUser}; ${ordersIndexStatus}`);
}

/** Kolom instruksi pembayaran Duitku untuk database yang sudah ada. */
async function migrateDuitkuPaymentFields(): Promise<void> {
  const columns: Array<[string, string]> = [
    ['payment_method', 'TEXT'],
    ['payment_reference', 'TEXT'],
    ['payment_url', 'TEXT'],
    ['qr_string', 'TEXT'],
    ['va_number', 'TEXT']
  ];

  if (pool) {
    for (const [name, type] of columns) {
      const found = await pool.query(
        'SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2 LIMIT 1',
        ['orders', name]
      );
      if (!found.rows.length) await pool.query(`ALTER TABLE orders ADD COLUMN ${name} ${type}`);
    }
    return;
  }
  if (!sqlite) return;
  const existing = sqlite.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  for (const [name, type] of columns) {
    if (!existing.some((column) => column.name === name)) {
      sqlite.exec(`ALTER TABLE orders ADD COLUMN ${name} ${type}`);
    }
  }
}

async function migrateWorkers(): Promise<void> {
  const workersSchema = `
    CREATE TABLE IF NOT EXISTS workers (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OFFLINE',
      host TEXT NOT NULL DEFAULT '',
      secret_hash TEXT,
      max_bots INTEGER NOT NULL DEFAULT 10,
      active_bots INTEGER NOT NULL DEFAULT 0,
      cpu_usage REAL NOT NULL DEFAULT 0,
      memory_usage REAL NOT NULL DEFAULT 0,
      last_heartbeat TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `;
  const workerStatusIdx = 'CREATE INDEX IF NOT EXISTS idx_workers_status ON workers(status)';
  const workerUserIdx = 'CREATE INDEX IF NOT EXISTS idx_workers_user ON workers(user_id)';
  const botWorkerIdx = 'CREATE INDEX IF NOT EXISTS idx_bots_worker ON bots(worker_id)';

  if (pool) {
    await pool.query(workersSchema);
    await pool.query(workerStatusIdx);
    const workerCols = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'workers'"
    );
    const workerNames = new Set(workerCols.rows.map((r) => String((r as Row).column_name)));
    if (!workerNames.has('user_id')) await pool.query('ALTER TABLE workers ADD COLUMN user_id TEXT');
    await pool.query(workerUserIdx);
    const botCols = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'bots'"
    );
    const names = new Set(botCols.rows.map((r) => String((r as Row).column_name)));
    if (!names.has('worker_id')) await pool.query('ALTER TABLE bots ADD COLUMN worker_id TEXT');
    if (!names.has('container_id')) await pool.query('ALTER TABLE bots ADD COLUMN container_id TEXT');
    await pool.query(botWorkerIdx);
    return;
  }

  if (!sqlite) return;
  sqlite.exec(`${workersSchema}; ${workerStatusIdx}`);
  const workerCols = sqlite.prepare('PRAGMA table_info(workers)').all() as Array<{ name: string }>;
  const workerNames = new Set(workerCols.map((c) => c.name));
  if (!workerNames.has('user_id')) sqlite.exec('ALTER TABLE workers ADD COLUMN user_id TEXT');
  sqlite.exec(workerUserIdx);
  const cols = sqlite.prepare('PRAGMA table_info(bots)').all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('worker_id')) sqlite.exec('ALTER TABLE bots ADD COLUMN worker_id TEXT');
  if (!names.has('container_id')) sqlite.exec('ALTER TABLE bots ADD COLUMN container_id TEXT');
  sqlite.exec(botWorkerIdx);
}

/** Database lama belum punya kolom edition; defaultnya java supaya bot lama tetap jalan. */
async function migrateEdition(): Promise<void> {
  const tables = ['servers', 'bots'];
  if (pool) {
    for (const table of tables) {
      const cols = await pool.query(
        'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1',
        [table]
      );
      const names = new Set(cols.rows.map((row) => String((row as Row).column_name)));
      if (!names.has('edition')) {
        await pool.query(`ALTER TABLE ${table} ADD COLUMN edition TEXT NOT NULL DEFAULT 'java'`);
      }
    }
    return;
  }
  if (!sqlite) return;
  for (const table of tables) {
    const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((column) => column.name === 'edition')) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN edition TEXT NOT NULL DEFAULT 'java'`);
    }
  }
}

async function migrateUserWorkers(): Promise<void> {
  const users = await query('SELECT id, name, bot_limit FROM users');
  for (const user of users) {
    const userId = str(user.id);
    if (!userId) continue;
    const existing = await query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [userId]);
    if (existing.length) continue;
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO workers (id, user_id, name, status, host, secret_hash, max_bots, active_bots, cpu_usage, memory_usage, last_heartbeat, created_at, updated_at)
       VALUES (?, ?, ?, 'OFFLINE', '', NULL, ?, 0, 0, 0, NULL, ?, ?)`,
      [crypto.randomUUID(), userId, `Worker ${str(user.name, 'User')}`, Math.max(1, num(user.bot_limit, DEFAULT_PLAN.botLimit)), now, now]
    );
  }
}

async function migrateProxyPool(): Promise<void> {
  const schema = `
    CREATE TABLE IF NOT EXISTS proxy_pool (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL DEFAULT 'socks5',
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      username TEXT,
      password_cipher TEXT,
      note TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      assigned_user_id TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `;
  const assignedIdx = 'CREATE INDEX IF NOT EXISTS idx_proxy_pool_assigned ON proxy_pool(assigned_user_id)';
  const enabledIdx = 'CREATE INDEX IF NOT EXISTS idx_proxy_pool_enabled ON proxy_pool(enabled)';
  if (pool) {
    await pool.query(schema);
    await pool.query(assignedIdx);
    await pool.query(enabledIdx);
    return;
  }
  if (!sqlite) return;
  sqlite.exec(`${schema}; ${assignedIdx}; ${enabledIdx}`);
}

export const store = {
  async init(): Promise<void> {
    if (env.isPostgres) {
      const { Pool: PgPool } = await import('pg');
      pool = new PgPool({ connectionString: env.databaseUrl });
      await pool.query('SELECT 1');
    } else {
      const { DatabaseSync } = await import('node:sqlite');
      const filePath = env.databaseUrl.replace(/^file:/i, '');
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      sqlite = new DatabaseSync(filePath);
      const schema = fs.readFileSync(path.join(env.backendDir, 'db', 'schema.sql'), 'utf8');
      sqlite.exec(schema);
    }
    await migratePlanSelection();
    await migrateEmailVerification();
    await migrateSessionVersion();
    await migrateAllowedIps();
    await migrateLastIp();
    await migrateDiscordLogin();
    await migrateProxyConfig();
    await migratePendingRegistrations();
    await migrateLoginApprovals();
    await migrateOrders();
    await migrateDuitkuPaymentFields();
    await migrateWorkers();
    await migrateEdition();
    await migrateUserWorkers();
    await migrateProxyPool();
  },

  async close(): Promise<void> {
    if (pool) await pool.end();
    if (sqlite) sqlite.close();
    pool = null;
    sqlite = null;
  },

  // ---- users -------------------------------------------------------------
  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const rows = await query('SELECT * FROM users WHERE lower(email) = lower(?) LIMIT 1', [email]);
    return rows[0] ? mapUser(rows[0]) : null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapUser(rows[0]) : null;
  },

  async findUserByDiscordId(discordId: string): Promise<UserRecord | null> {
    const rows = await query('SELECT * FROM users WHERE discord_id = ? LIMIT 1', [discordId]);
    return rows[0] ? mapUser(rows[0]) : null;
  },

  async createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    role?: Role;
    botLimit?: number;
    plan?: string;
    planSelected?: boolean;
    emailVerified?: boolean;
    emailVerifiedAt?: string | null;
    allowedIps?: string[];
    discordId?: string | null;
  }): Promise<UserRecord> {
    const existing = await this.findUserByEmail(input.email);
    if (existing) throw conflict('Email sudah terdaftar', 'EMAIL_TAKEN');
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const allowedIps = [...new Set((input.allowedIps ?? []).map((value) => normalizeIpEntry(String(value))).filter(Boolean))];
    await exec(
      `INSERT INTO users (id, name, email, password_hash, role, plan, bot_limit, plan_selected, active, notification_enabled, email_verified, email_verified_at, session_version, allowed_ips, discord_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, 0, ?, ?, ?, ?)`,
      [
        id,
        input.name,
        input.email.toLowerCase(),
        input.passwordHash,
        input.role || 'USER',
        input.plan || DEFAULT_PLAN.id,
        input.botLimit ?? DEFAULT_PLAN.botLimit,
        input.planSelected ? 1 : 0,
        input.emailVerified ? 1 : 0,
        input.emailVerifiedAt || null,
        JSON.stringify(allowedIps),
        input.discordId || null,
        now,
        now
      ]
    );
    return (await this.findUserById(id))!;
  },

  async listUsers(): Promise<UserRecord[]> {
    const rows = await query('SELECT * FROM users ORDER BY created_at DESC');
    return rows.map(mapUser);
  },

  async updateUser(id: string, patch: Partial<Record<string, unknown>>): Promise<UserRecord | null> {
    if (patch.email !== undefined) {
      const taken = await this.findUserByEmail(String(patch.email));
      if (taken && taken.id !== id) throw conflict('Email sudah dipakai user lain', 'EMAIL_TAKEN');
      patch.email = String(patch.email).toLowerCase();
    }
    if (patch.allowedIps !== undefined && patch.allowed_ips === undefined) {
      patch.allowed_ips = patch.allowedIps;
    }
    if (Array.isArray(patch.allowed_ips)) {
      const normalized = [...new Set(patch.allowed_ips.map((value) => normalizeIpEntry(String(value))).filter(Boolean))];
      patch.allowed_ips = JSON.stringify(normalized);
    }
    if (patch.notificationEnabled !== undefined && patch.notification_enabled === undefined) {
      patch.notification_enabled = patch.notificationEnabled;
    }
    if (patch.planSelected !== undefined && patch.plan_selected === undefined) {
      patch.plan_selected = patch.planSelected;
    }
    if (patch.botLimit !== undefined && patch.bot_limit === undefined) {
      patch.bot_limit = patch.botLimit;
    }
    if (patch.emailVerified !== undefined && patch.email_verified === undefined) {
      patch.email_verified = patch.emailVerified;
    }
    if (patch.emailVerifiedAt !== undefined && patch.email_verified_at === undefined) {
      patch.email_verified_at = patch.emailVerifiedAt;
    }
    if (patch.sessionVersion !== undefined && patch.session_version === undefined) {
      patch.session_version = patch.sessionVersion;
    }
    if (patch.passwordHash !== undefined && patch.password_hash === undefined) {
      patch.password_hash = patch.passwordHash;
    }
    if (patch.proxyEnabled !== undefined && patch.proxy_enabled === undefined) {
      patch.proxy_enabled = patch.proxyEnabled;
    }
    if (patch.proxyType !== undefined && patch.proxy_type === undefined) {
      patch.proxy_type = patch.proxyType;
    }
    if (patch.proxyHost !== undefined && patch.proxy_host === undefined) {
      patch.proxy_host = patch.proxyHost;
    }
    if (patch.proxyPort !== undefined && patch.proxy_port === undefined) {
      patch.proxy_port = patch.proxyPort;
    }
    if (patch.proxyUsername !== undefined && patch.proxy_username === undefined) {
      patch.proxy_username = patch.proxyUsername;
    }
    if (patch.proxyPasswordCipher !== undefined && patch.proxy_password_cipher === undefined) {
      patch.proxy_password_cipher = patch.proxyPasswordCipher;
    }
    if (patch.lastIp !== undefined && patch.last_ip === undefined) {
      patch.last_ip = patch.lastIp;
    }
    if (patch.discordId !== undefined && patch.discord_id === undefined) {
      patch.discord_id = patch.discordId || null;
    }
    await buildUpdate('users', id, patch, [
      'name',
      'email',
      'password_hash',
      'role',
      'plan',
      'bot_limit',
      'plan_selected',
      'active',
      'notification_enabled',
      'email_verified',
      'email_verified_at',
      'session_version',
      'allowed_ips',
      'last_ip',
      'discord_id',
      'proxy_enabled',
      'proxy_type',
      'proxy_host',
      'proxy_port',
      'proxy_username',
      'proxy_password_cipher'
    ]);
    return this.findUserById(id);
  },

  /** Mematikan semua JWT yang dikeluarkan untuk user ini (logout/ganti password). */
  async invalidateUserSessions(id: string): Promise<void> {
    await exec('UPDATE users SET session_version = session_version + 1, updated_at = ? WHERE id = ?', [
      new Date().toISOString(),
      id
    ]);
  },

  async deleteUser(id: string): Promise<void> {
    await exec('DELETE FROM bot_logs WHERE bot_id IN (SELECT id FROM bots WHERE user_id = ?)', [id]);
    await exec('DELETE FROM bots WHERE user_id = ?', [id]);
    await exec('DELETE FROM servers WHERE user_id = ?', [id]);
    await exec('DELETE FROM workers WHERE user_id = ?', [id]);
    await exec('DELETE FROM email_verification_otps WHERE user_id = ?', [id]);
    await exec('DELETE FROM login_approvals WHERE user_id = ?', [id]);
    await exec('DELETE FROM users WHERE id = ?', [id]);
  },

  // ---- email verification ------------------------------------------------
  async invalidateEmailVerificationOtps(userId: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' = 'EMAIL_VERIFICATION'): Promise<void> {
    await exec('DELETE FROM email_verification_otps WHERE user_id = ? AND purpose = ?', [userId, purpose]);
  },

  async createEmailVerificationOtp(input: {
    userId: string;
    email: string;
    codeHash: string;
    expiresAt: string;
    purpose?: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';
  }): Promise<EmailVerificationOtpRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const purpose = input.purpose || 'EMAIL_VERIFICATION';
    await exec(
      `INSERT INTO email_verification_otps (id, user_id, email, code_hash, purpose, expires_at, consumed_at, attempts, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?)`,
      [id, input.userId, input.email.toLowerCase(), input.codeHash, purpose, input.expiresAt, now]
    );
    const rows = await query('SELECT * FROM email_verification_otps WHERE id = ? LIMIT 1', [id]);
    return mapEmailVerificationOtp(rows[0]);
  },

  async getLatestEmailVerificationOtp(
    userId: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' = 'EMAIL_VERIFICATION'
  ): Promise<EmailVerificationOtpRecord | null> {
    const rows = await query(
      'SELECT * FROM email_verification_otps WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1',
      [userId, purpose]
    );
    return rows[0] ? mapEmailVerificationOtp(rows[0]) : null;
  },

  async incrementEmailVerificationOtpAttempts(id: string): Promise<void> {
    await exec('UPDATE email_verification_otps SET attempts = attempts + 1 WHERE id = ?', [id]);
  },

  async consumeEmailVerificationOtp(id: string): Promise<void> {
    await exec('UPDATE email_verification_otps SET consumed_at = ? WHERE id = ?', [new Date().toISOString(), id]);
  },

  async countRecentEmailVerificationOtps(
    userId: string,
    sinceIso: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' = 'EMAIL_VERIFICATION'
  ): Promise<number> {
    const rows = await query(
      'SELECT count(*) AS total FROM email_verification_otps WHERE user_id = ? AND purpose = ? AND created_at >= ?',
      [userId, purpose, sinceIso]
    );
    return num(rows[0]?.total);
  },

  // ---- pending registrations ---------------------------------------------
  async findPendingRegistrationByEmail(email: string): Promise<PendingRegistrationRecord | null> {
    const rows = await query('SELECT * FROM pending_registrations WHERE lower(email) = lower(?) LIMIT 1', [email]);
    return rows[0] ? mapPendingRegistration(rows[0]) : null;
  },

  async upsertPendingRegistration(input: {
    name: string;
    email: string;
    passwordHash: string;
    codeHash: string;
    expiresAt: string;
  }): Promise<PendingRegistrationRecord> {
    const now = new Date().toISOString();
    await exec('DELETE FROM pending_registrations WHERE lower(email) = lower(?)', [input.email]);
    const id = crypto.randomUUID();
    await exec(
      `INSERT INTO pending_registrations (id, name, email, password_hash, code_hash, expires_at, attempts, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [id, input.name, input.email.toLowerCase(), input.passwordHash, input.codeHash, input.expiresAt, now, now]
    );
    return (await this.findPendingRegistrationByEmail(input.email))!;
  },

  async incrementPendingRegistrationAttempts(id: string): Promise<void> {
    await exec('UPDATE pending_registrations SET attempts = attempts + 1 WHERE id = ?', [id]);
  },

  async deletePendingRegistration(id: string): Promise<void> {
    await exec('DELETE FROM pending_registrations WHERE id = ?', [id]);
  },

  async deletePendingRegistrationByEmail(email: string): Promise<void> {
    await exec('DELETE FROM pending_registrations WHERE lower(email) = lower(?)', [email]);
  },

  // ---- login approvals ---------------------------------------------------
  async createLoginApproval(input: {
    userId: string;
    ip: string;
    userAgent: string | null;
    reason: 'LOGIN' | 'SESSION';
    tokenHash: string;
    tokenCipher: string | null;
    expiresAt: string;
    notifiedAt: string;
  }): Promise<LoginApprovalRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO login_approvals (
         id, user_id, ip, user_agent, reason, token_hash, token_cipher, status,
         resolved_at, resolved_by, expires_at, notified_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, NULL, ?, ?, ?, ?)`,
      [
        id,
        input.userId,
        input.ip,
        input.userAgent,
        input.reason,
        input.tokenHash,
        input.tokenCipher,
        input.expiresAt,
        input.notifiedAt,
        now,
        now
      ]
    );
    return (await this.findLoginApprovalById(id))!;
  },

  async findLoginApprovalById(id: string): Promise<LoginApprovalRecord | null> {
    const rows = await query('SELECT * FROM login_approvals WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapLoginApproval(rows[0]) : null;
  },

  async findLoginApprovalByTokenHash(tokenHash: string): Promise<LoginApprovalRecord | null> {
    const rows = await query('SELECT * FROM login_approvals WHERE token_hash = ? LIMIT 1', [tokenHash]);
    return rows[0] ? mapLoginApproval(rows[0]) : null;
  },

  /** Permintaan yang masih bisa diproses (belum expired / belum diputuskan). */
  async listActiveLoginApprovals(userId: string): Promise<LoginApprovalRecord[]> {
    const rows = await query(
      `SELECT * FROM login_approvals
       WHERE user_id = ? AND status = 'PENDING' AND expires_at > ?
       ORDER BY created_at DESC`,
      [userId, new Date().toISOString()]
    );
    return rows.map(mapLoginApproval);
  },

  async listPendingLoginApprovals(userId: string): Promise<LoginApprovalRecord[]> {
    const rows = await query(
      `SELECT * FROM login_approvals
       WHERE user_id = ? AND status IN ('PENDING', 'APPROVED') AND expires_at > ?
       ORDER BY created_at DESC LIMIT 20`,
      [userId, new Date().toISOString()]
    );
    return rows.map(mapLoginApproval);
  },

  async updateLoginApproval(
    id: string,
    patch: Partial<Record<string, unknown>>
  ): Promise<LoginApprovalRecord | null> {
    await buildUpdate('login_approvals', id, patch, ['status', 'resolved_at', 'resolved_by', 'notified_at']);
    return this.findLoginApprovalById(id);
  },

  async deleteLoginApprovalsByUser(userId: string): Promise<void> {
    await exec('DELETE FROM login_approvals WHERE user_id = ?', [userId]);
  },

  // ---- servers -----------------------------------------------------------
  async listServers(userId: string): Promise<ServerRecord[]> {
    const rows = await query('SELECT * FROM servers WHERE user_id = ? ORDER BY created_at DESC', [userId]);
    return rows.map(mapServer);
  },

  async getServer(userId: string, id: string): Promise<ServerRecord | null> {
    const rows = await query('SELECT * FROM servers WHERE id = ? AND user_id = ? LIMIT 1', [id, userId]);
    return rows[0] ? mapServer(rows[0]) : null;
  },

  async createServer(input: Omit<ServerRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<ServerRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO servers (id, user_id, name, host, port, edition, minecraft_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.userId, input.name, input.host, input.port, normalizeEdition(input.edition), input.minecraftVersion, now, now]
    );
    return (await this.getServer(input.userId, id))!;
  },

  async updateServer(userId: string, id: string, patch: Record<string, unknown>): Promise<ServerRecord | null> {
    const current = await this.getServer(userId, id);
    if (!current) return null;
    await buildUpdate('servers', id, patch, ['name', 'host', 'port', 'edition', 'minecraft_version']);
    return this.getServer(userId, id);
  },

  async deleteServer(userId: string, id: string): Promise<boolean> {
    const result = await exec('DELETE FROM servers WHERE id = ? AND user_id = ?', [id, userId]);
    void result;
    return !(await this.getServer(userId, id));
  },

  // ---- bots --------------------------------------------------------------
  async listBots(userId?: string): Promise<BotRecord[]> {
    const rows = userId
      ? await query('SELECT * FROM bots WHERE user_id = ? ORDER BY created_at DESC', [userId])
      : await query('SELECT * FROM bots ORDER BY created_at DESC');
    return rows.map(mapBot);
  },

  async getBot(id: string, userId?: string): Promise<BotRecord | null> {
    const rows = userId
      ? await query('SELECT * FROM bots WHERE id = ? AND user_id = ? LIMIT 1', [id, userId])
      : await query('SELECT * FROM bots WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapBot(rows[0]) : null;
  },

  async countBots(userId: string): Promise<number> {
    const rows = await query('SELECT count(*) AS total FROM bots WHERE user_id = ?', [userId]);
    return num(rows[0]?.total);
  },

  async countRunningBots(userId: string): Promise<number> {
    const rows = await query(
      `SELECT count(*) AS total FROM bots
       WHERE user_id = ? AND status IN ('QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED')`,
      [userId]
    );
    return num(rows[0]?.total);
  },

  async createBot(input: Omit<BotRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<BotRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO bots (
         id, user_id, name, server_id, worker_id, container_id, host, port, edition, minecraft_version, auth_mode, username,
         password_cipher, status, status_detail, pid, control_port, control_token, started_at,
         total_uptime_ms, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.userId,
        input.name,
        input.serverId,
        input.workerId,
        input.containerId,
        input.host,
        input.port,
        normalizeEdition(input.edition),
        input.minecraftVersion,
        input.authMode,
        input.username,
        input.passwordCipher,
        input.status,
        JSON.stringify(input.statusDetail || {}),
        input.pid,
        input.controlPort,
        input.controlToken,
        input.startedAt,
        input.totalUptimeMs,
        now,
        now
      ]
    );
    return (await this.getBot(id))!;
  },

  async updateBot(id: string, patch: Partial<Record<string, unknown>>): Promise<BotRecord | null> {
    await buildUpdate('bots', id, patch, [
      'name',
      'server_id',
      'worker_id',
      'container_id',
      'host',
      'port',
      'edition',
      'minecraft_version',
      'auth_mode',
      'username',
      'password_cipher',
      'status',
      'status_detail',
      'pid',
      'control_port',
      'control_token',
      'started_at',
      'total_uptime_ms'
    ]);
    return this.getBot(id);
  },

  async deleteBot(id: string): Promise<void> {
    await exec('DELETE FROM bot_logs WHERE bot_id = ?', [id]);
    await exec('DELETE FROM bots WHERE id = ?', [id]);
  },

  // ---- workers -----------------------------------------------------------
  async listWorkers(limit?: number, offset = 0): Promise<WorkerRecord[]> {
    const lim = limit !== undefined ? Math.min(Math.max(limit, 1), 1000) : null;
    const rows =
      lim === null
        ? await query('SELECT * FROM workers ORDER BY created_at DESC')
        : await query('SELECT * FROM workers ORDER BY created_at DESC LIMIT ? OFFSET ?', [lim, Math.max(offset, 0)]);
    return rows.map(mapWorker);
  },

  async countWorkers(): Promise<number> {
    const rows = await query('SELECT count(*) AS total FROM workers');
    return num(rows[0]?.total);
  },

  async getWorker(id: string): Promise<WorkerRecord | null> {
    const rows = await query('SELECT * FROM workers WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapWorker(rows[0]) : null;
  },

  async createWorker(input: {
    id?: string;
    userId?: string | null;
    name: string;
    host?: string;
    secretHash?: string | null;
    maxBots?: number;
    status?: WorkerStatus;
  }): Promise<WorkerRecord> {
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO workers (id, user_id, name, status, host, secret_hash, max_bots, active_bots, cpu_usage, memory_usage, last_heartbeat, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?)`,
      [
        id,
        input.userId ?? null,
        input.name,
        input.status || 'OFFLINE',
        input.host || '',
        input.secretHash || null,
        input.maxBots ?? 10,
        now,
        now,
        now
      ]
    );
    return (await this.getWorker(id))!;
  },

  async findWorkerByUserId(userId: string): Promise<WorkerRecord | null> {
    const rows = await query('SELECT * FROM workers WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', [userId]);
    return rows[0] ? mapWorker(rows[0]) : null;
  },

  async updateWorker(id: string, patch: Partial<Record<string, unknown>>): Promise<WorkerRecord | null> {
    await buildUpdate('workers', id, patch, [
      'user_id',
      'name',
      'status',
      'host',
      'secret_hash',
      'max_bots',
      'active_bots',
      'cpu_usage',
      'memory_usage',
      'last_heartbeat'
    ]);
    return this.getWorker(id);
  },

  async deleteWorker(id: string): Promise<void> {
    await exec('UPDATE bots SET worker_id = NULL, container_id = NULL WHERE worker_id = ?', [id]);
    await exec('DELETE FROM workers WHERE id = ?', [id]);
  },

  async listBotsByWorker(workerId: string): Promise<BotRecord[]> {
    const rows = await query('SELECT * FROM bots WHERE worker_id = ? ORDER BY created_at DESC', [workerId]);
    return rows.map(mapBot);
  },

  async countActiveBotsByWorker(workerId: string): Promise<number> {
    const rows = await query(
      `SELECT count(*) AS total FROM bots
       WHERE worker_id = ? AND status IN ('QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED')`,
      [workerId]
    );
    return num(rows[0]?.total);
  },

  async markStaleWorkersOffline(timeoutMs: number): Promise<WorkerRecord[]> {
    const workers = await this.listWorkers();
    const cutoff = Date.now() - timeoutMs;
    const stale: WorkerRecord[] = [];
    for (const worker of workers) {
      if (worker.status === 'OFFLINE') continue;
      const last = worker.lastHeartbeat ? new Date(worker.lastHeartbeat).getTime() : 0;
      if (!last || last < cutoff) {
        const updated = await this.updateWorker(worker.id, { status: 'OFFLINE', active_bots: 0 });
        if (updated) stale.push(updated);
      }
    }
    return stale;
  },

  // ---- logs --------------------------------------------------------------
  async addBotLog(botId: string, level: string, message: string): Promise<BotLogRecord> {
    const record: BotLogRecord = {
      id: crypto.randomUUID(),
      botId,
      level,
      message,
      createdAt: new Date().toISOString()
    };
    await exec(
      'INSERT INTO bot_logs (id, bot_id, level, message, created_at) VALUES (?, ?, ?, ?, ?)',
      [record.id, record.botId, record.level, record.message, record.createdAt]
    );
    return record;
  },

  async listBotLogs(botId: string, limit = 200): Promise<BotLogRecord[]> {
    const rows = await query(
      'SELECT * FROM bot_logs WHERE bot_id = ? ORDER BY created_at DESC, id DESC LIMIT ?',
      [botId, Math.min(Math.max(limit, 1), 1000)]
    );
    return rows.map(mapLog).reverse();
  },

  /** Menghapus log bot yang dibuat pada atau sebelum `cutoff` dan mengembalikan jumlah baris terhapus. */
  async deleteBotLogsUpTo(cutoff: string): Promise<number> {
    return execCount('DELETE FROM bot_logs WHERE created_at <= ?', [cutoff]);
  },

  async addSystemLog(level: string, message: string, meta: Record<string, unknown> = {}): Promise<SystemLogRecord> {
    const record: SystemLogRecord = {
      id: crypto.randomUUID(),
      level,
      message,
      meta,
      createdAt: new Date().toISOString()
    };
    await exec(
      'INSERT INTO system_logs (id, level, message, meta, created_at) VALUES (?, ?, ?, ?, ?)',
      [record.id, record.level, record.message, JSON.stringify(meta), record.createdAt]
    );
    return record;
  },

  async listSystemLogs(limit = 200, offset = 0): Promise<SystemLogRecord[]> {
    const rows = await query(
      'SELECT * FROM system_logs ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?',
      [Math.min(Math.max(limit, 1), 1000), Math.max(offset, 0)]
    );
    return rows.map(mapSystemLog);
  },

  async countSystemLogs(): Promise<number> {
    const rows = await query('SELECT count(*) AS total FROM system_logs');
    return num(rows[0]?.total);
  },

  // ---- orders / payments -------------------------------------------------
  async createOrder(input: {
    userId: string;
    plan: string;
    amount: number;
    status?: OrderStatus;
    paymentMethod?: string | null;
  }): Promise<OrderRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status = input.status || 'PENDING';
    await exec(
      `INSERT INTO orders (id, user_id, plan, amount, status, payment_method, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.userId, input.plan, input.amount, status, input.paymentMethod || null, now, now]
    );
    const rows = await query('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
    return mapOrder(rows[0]);
  },

  async getOrderById(id: string, userId?: string): Promise<OrderRecord | null> {
    const rows = userId
      ? await query('SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1', [id, userId])
      : await query('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapOrder(rows[0]) : null;
  },

  async findPendingOrder(userId: string, plan: string): Promise<OrderRecord | null> {
    const rows = await query(
      "SELECT * FROM orders WHERE user_id = ? AND plan = ? AND status = 'PENDING' ORDER BY created_at DESC LIMIT 1",
      [userId, plan]
    );
    return rows[0] ? mapOrder(rows[0]) : null;
  },

  async findPaidOrder(userId: string, plan: string): Promise<OrderRecord | null> {
    const rows = await query(
      "SELECT * FROM orders WHERE user_id = ? AND plan = ? AND status = 'PAID' ORDER BY created_at DESC LIMIT 1",
      [userId, plan]
    );
    return rows[0] ? mapOrder(rows[0]) : null;
  },

  /** Menandai checkout lama sebagai dibatalkan sebelum invoice Duitku baru dibuat. */
  async cancelPendingOrders(userId: string, plan: string): Promise<void> {
    await exec(
      "UPDATE orders SET status = 'CANCELLED', updated_at = ? WHERE user_id = ? AND plan = ? AND status = 'PENDING'",
      [new Date().toISOString(), userId, plan]
    );
  },

  async updateOrder(id: string, patch: Partial<Record<string, unknown>>): Promise<OrderRecord | null> {
    const updated = await buildUpdate('orders', id, patch, [
      'plan',
      'amount',
      'status',
      'payment_method',
      'payment_reference',
      'payment_url',
      'qr_string',
      'va_number'
    ]);
    if (!updated) return this.getOrderById(id);
    const rows = await query('SELECT * FROM orders WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapOrder(rows[0]) : null;
  },

  // ---- aggregate ---------------------------------------------------------
  async statsForUser(userId: string): Promise<DashboardStats> {
    const rows = await query(
      `SELECT
         count(*) AS total_bots,
         sum(CASE WHEN status IN ('QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED') THEN 1 ELSE 0 END) AS active_bots,
         sum(total_uptime_ms) AS total_uptime_ms
       FROM bots WHERE user_id = ?`,
      [userId]
    );
    const row = rows[0] || {};
    const totalBots = num(row.total_bots);
    const activeBots = num(row.active_bots);
    const bots = await this.listBots(userId);
    const now = Date.now();
    const liveUptime = bots.reduce((sum, bot) => {
      if (['QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status) && bot.startedAt) {
        return sum + Math.max(0, now - new Date(bot.startedAt).getTime());
      }
      return sum;
    }, 0);
    return {
      totalBots,
      activeBots,
      offlineBots: totalBots - activeBots,
      totalUptimeMs: num(row.total_uptime_ms) + liveUptime
    };
  },

  async overview(): Promise<AdminOverview> {
    const userRows = await query(
      `SELECT count(*) AS total_users,
              sum(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_users FROM users`
    );
    const botRows = await query(
      `SELECT count(*) AS total_bots,
              sum(CASE WHEN status = 'ONLINE' THEN 1 ELSE 0 END) AS online_bots FROM bots`
    );
    const workerRows = await query(
      `SELECT count(*) AS total_workers,
              sum(CASE WHEN status = 'ONLINE' OR status = 'BUSY' OR status = 'DRAINING' THEN 1 ELSE 0 END) AS online_workers,
              avg(cpu_usage) AS avg_cpu,
              avg(memory_usage) AS avg_ram
       FROM workers`
    );
    const totalUsers = num(userRows[0]?.total_users);
    const activeUsers = num(userRows[0]?.active_users);
    const totalBots = num(botRows[0]?.total_bots);
    const onlineBots = num(botRows[0]?.online_bots);
    const workerCount = num(workerRows[0]?.total_workers);
    const avgCpu = num(workerRows[0]?.avg_cpu);
    const avgRam = num(workerRows[0]?.avg_ram);
    return {
      totalUsers,
      activeUsers,
      totalBots,
      onlineBots,
      workers: workerCount,
      cpuUsage: workerCount ? Math.round(avgCpu * 10) / 10 : 0,
      ramUsage: workerCount ? Math.round(avgRam * 10) / 10 : 0
    };
  },

  // ---- proxy pool --------------------------------------------------------
  async listProxyPool(): Promise<Array<ProxyPoolRecord & { assignedUserName: string | null; assignedUserEmail: string | null }>> {
    const rows = await query(
      `SELECT p.*, u.name AS assigned_user_name, u.email AS assigned_user_email
       FROM proxy_pool p
       LEFT JOIN users u ON u.id = p.assigned_user_id
       ORDER BY p.created_at DESC`
    );
    return rows.map((row) => ({
      ...mapProxyPool(row),
      assignedUserName: row.assigned_user_name ? str(row.assigned_user_name) : null,
      assignedUserEmail: row.assigned_user_email ? str(row.assigned_user_email) : null
    }));
  },

  async getProxyPoolEntry(id: string): Promise<ProxyPoolRecord | null> {
    const rows = await query('SELECT * FROM proxy_pool WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? mapProxyPool(rows[0]) : null;
  },

  async findProxyPoolByAssignedUser(userId: string): Promise<ProxyPoolRecord | null> {
    const rows = await query('SELECT * FROM proxy_pool WHERE assigned_user_id = ? LIMIT 1', [userId]);
    return rows[0] ? mapProxyPool(rows[0]) : null;
  },

  async createProxyPoolEntry(input: {
    type: 'socks4' | 'socks5';
    host: string;
    port: number;
    username?: string | null;
    passwordCipher?: string | null;
    note?: string | null;
    enabled?: boolean;
  }): Promise<ProxyPoolRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO proxy_pool (id, type, host, port, username, password_cipher, note, enabled, assigned_user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      [
        id,
        input.type,
        input.host,
        input.port,
        input.username || null,
        input.passwordCipher || null,
        input.note || null,
        input.enabled === false ? 0 : 1,
        now,
        now
      ]
    );
    return (await this.getProxyPoolEntry(id))!;
  },

  async updateProxyPoolEntry(id: string, patch: Partial<Record<string, unknown>>): Promise<ProxyPoolRecord | null> {
    await buildUpdate('proxy_pool', id, patch, [
      'type',
      'host',
      'port',
      'username',
      'password_cipher',
      'note',
      'enabled',
      'assigned_user_id'
    ]);
    return this.getProxyPoolEntry(id);
  },

  async deleteProxyPoolEntry(id: string): Promise<void> {
    const entry = await this.getProxyPoolEntry(id);
    if (entry?.assignedUserId) {
      await exec(
        'UPDATE users SET proxy_enabled = 0, proxy_host = NULL, proxy_port = NULL, proxy_username = NULL, proxy_password_cipher = NULL, updated_at = ? WHERE id = ?',
        [new Date().toISOString(), entry.assignedUserId]
      );
    }
    await exec('DELETE FROM proxy_pool WHERE id = ?', [id]);
  },

  async unassignProxyPoolForUser(userId: string): Promise<void> {
    const now = new Date().toISOString();
    await exec('UPDATE proxy_pool SET assigned_user_id = NULL, updated_at = ? WHERE assigned_user_id = ?', [now, userId]);
  },

  async applyProxyPoolEntryToUser(userId: string, entry: ProxyPoolRecord): Promise<void> {
    await exec(
      `UPDATE users
       SET proxy_enabled = 1, proxy_type = ?, proxy_host = ?, proxy_port = ?, proxy_username = ?, proxy_password_cipher = ?, updated_at = ?
       WHERE id = ?`,
      [entry.type, entry.host, entry.port, entry.username, entry.passwordCipher, new Date().toISOString(), userId]
    );
  },

  async assignProxyFromPool(userId: string): Promise<ProxyPoolRecord | null> {
    const user = await this.findUserById(userId);
    if (!user) return null;

    if (user.proxyHost && user.proxyPort) {
      if (!user.proxyEnabled) {
        await exec('UPDATE users SET proxy_enabled = 1, updated_at = ? WHERE id = ?', [new Date().toISOString(), userId]);
      }
      return this.findProxyPoolByAssignedUser(userId);
    }

    const existing = await this.findProxyPoolByAssignedUser(userId);
    if (existing && existing.enabled) {
      await this.applyProxyPoolEntryToUser(userId, existing);
      return existing;
    }

    const rows = await query(
      'SELECT * FROM proxy_pool WHERE enabled = 1 AND assigned_user_id IS NULL ORDER BY created_at ASC LIMIT 1'
    );
    const candidate = rows[0] ? mapProxyPool(rows[0]) : null;
    if (!candidate) return null;

    const now = new Date().toISOString();
    await exec(
      'UPDATE proxy_pool SET assigned_user_id = ?, updated_at = ? WHERE id = ? AND assigned_user_id IS NULL',
      [userId, now, candidate.id]
    );
    const claimed = await this.getProxyPoolEntry(candidate.id);
    if (!claimed || claimed.assignedUserId !== userId) return null;
    await this.applyProxyPoolEntryToUser(userId, claimed);
    return claimed;
  }
};

export { badRequest, notFound };
