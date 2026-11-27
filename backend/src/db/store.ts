import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Pool } from 'pg';
import { env } from '../config/env';
import { badRequest, conflict, notFound } from '../lib/errors';
import type {
  AdminOverview,
  AuthMode,
  BotLogRecord,
  BotRecord,
  BotStatus,
  BotStatusDetail,
  DashboardStats,
  Role,
  ServerRecord,
  SystemLogRecord,
  UserRecord
} from '../types';

type Row = Record<string, unknown>;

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
    plan: str(row.plan, 'free'),
    botLimit: num(row.bot_limit, 1),
    active: bool(row.active),
    notificationEnabled: bool(row.notification_enabled),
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
    minecraftVersion: str(row.minecraft_version, '1.21.1'),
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
    host: str(row.host),
    port: num(row.port, 25565),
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

  async createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    role?: Role;
    botLimit?: number;
    plan?: string;
  }): Promise<UserRecord> {
    const existing = await this.findUserByEmail(input.email);
    if (existing) throw conflict('Email sudah terdaftar', 'EMAIL_TAKEN');
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    await exec(
      `INSERT INTO users (id, name, email, password_hash, role, plan, bot_limit, active, notification_enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
      [
        id,
        input.name,
        input.email.toLowerCase(),
        input.passwordHash,
        input.role || 'USER',
        input.plan || 'free',
        input.botLimit ?? 1,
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
    await buildUpdate('users', id, patch, [
      'name',
      'email',
      'password_hash',
      'role',
      'plan',
      'bot_limit',
      'active',
      'notification_enabled'
    ]);
    return this.findUserById(id);
  },

  async deleteUser(id: string): Promise<void> {
    await exec('DELETE FROM bot_logs WHERE bot_id IN (SELECT id FROM bots WHERE user_id = ?)', [id]);
    await exec('DELETE FROM bots WHERE user_id = ?', [id]);
    await exec('DELETE FROM servers WHERE user_id = ?', [id]);
    await exec('DELETE FROM users WHERE id = ?', [id]);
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
      `INSERT INTO servers (id, user_id, name, host, port, minecraft_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.userId, input.name, input.host, input.port, input.minecraftVersion, now, now]
    );
    return (await this.getServer(input.userId, id))!;
  },

  async updateServer(userId: string, id: string, patch: Record<string, unknown>): Promise<ServerRecord | null> {
    const current = await this.getServer(userId, id);
    if (!current) return null;
    await buildUpdate('servers', id, patch, ['name', 'host', 'port', 'minecraft_version']);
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
       WHERE user_id = ? AND status IN ('STARTING', 'ONLINE', 'RESTARTING')`,
      [userId]
    );
    return num(rows[0]?.total);
  },

  async createBot(input: Omit<BotRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<BotRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await exec(
      `INSERT INTO bots (
         id, user_id, name, server_id, host, port, minecraft_version, auth_mode, username,
         password_cipher, status, status_detail, pid, control_port, control_token, started_at,
         total_uptime_ms, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.userId,
        input.name,
        input.serverId,
        input.host,
        input.port,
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
      'host',
      'port',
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

  async listSystemLogs(limit = 200): Promise<SystemLogRecord[]> {
    const rows = await query(
      'SELECT * FROM system_logs ORDER BY created_at DESC, id DESC LIMIT ?',
      [Math.min(Math.max(limit, 1), 1000)]
    );
    return rows.map(mapSystemLog);
  },

  // ---- aggregate ---------------------------------------------------------
  async statsForUser(userId: string): Promise<DashboardStats> {
    const rows = await query(
      `SELECT
         count(*) AS total_bots,
         sum(CASE WHEN status IN ('STARTING', 'ONLINE', 'RESTARTING') THEN 1 ELSE 0 END) AS active_bots,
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
      if ((bot.status === 'ONLINE' || bot.status === 'STARTING') && bot.startedAt) {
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
    const totalUsers = num(userRows[0]?.total_users);
    const activeUsers = num(userRows[0]?.active_users);
    const totalBots = num(botRows[0]?.total_bots);
    const onlineBots = num(botRows[0]?.online_bots);
    return {
      totalUsers,
      activeUsers,
      totalBots,
      onlineBots,
      workers: 1,
      cpuUsage: Math.min(96, 6 + onlineBots * 9),
      ramUsage: Math.min(94, 12 + onlineBots * 14)
    };
  }
};

export { badRequest, notFound };
