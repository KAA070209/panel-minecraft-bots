import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');
const rootDir = path.resolve(backendDir, '..');

dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(backendDir, '.env') });

const schema = fs.readFileSync(path.join(backendDir, 'db', 'schema.sql'), 'utf8');
const rawUrl = process.env.DATABASE_URL || 'file:./data/minebotpanel.db';

if (/^postgres(ql)?:\/\//i.test(rawUrl)) {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: rawUrl });
  try {
    const table = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'users' LIMIT 1"
    );
    const column = table.rowCount
      ? await pool.query(
          "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'plan_selected' LIMIT 1"
        )
      : null;
    const botsTable = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'bots' LIMIT 1"
    );
    if (botsTable.rowCount) {
      const botCols = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'bots'"
      );
      const names = new Set(botCols.rows.map((r) => r.column_name));
      if (!names.has('worker_id')) await pool.query('ALTER TABLE bots ADD COLUMN worker_id TEXT');
      if (!names.has('container_id')) await pool.query('ALTER TABLE bots ADD COLUMN container_id TEXT');
    }
    await pool.query(schema);
    const orderCols = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'orders'"
    );
    const orderNames = new Set(orderCols.rows.map((r) => r.column_name));
    for (const [name, type] of [
      ['payment_method', 'TEXT'],
      ['payment_reference', 'TEXT'],
      ['payment_url', 'TEXT'],
      ['qr_string', 'TEXT'],
      ['va_number', 'TEXT']
    ]) {
      if (!orderNames.has(name)) await pool.query(`ALTER TABLE orders ADD COLUMN ${name} ${type}`);
    }
    // Database lama: baris yang sudah ada dianggap sudah memilih paket.
    if (table.rowCount && !column?.rowCount) {
      await pool.query('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 0');
      await pool.query('UPDATE users SET plan_selected = 1');
    }
    if (table.rowCount) {
      const sessionColumn = await pool.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'session_version' LIMIT 1"
      );
      if (!sessionColumn.rowCount) {
        await pool.query('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
      }
      const discordColumn = await pool.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'discord_id' LIMIT 1"
      );
      if (!discordColumn.rowCount) await pool.query('ALTER TABLE users ADD COLUMN discord_id TEXT');
      await pool.query(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_discord_id ON users(discord_id) WHERE discord_id IS NOT NULL'
      );
    }
    console.log('PostgreSQL schema siap.');
  } finally {
    await pool.end();
  }
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(backendDir, rawUrl.replace(/^file:/i, '') || './data/minebotpanel.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  const tableNames = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name);
  if (tableNames.includes('bots')) {
    const botColumns = db.prepare('PRAGMA table_info(bots)').all().map((c) => c.name);
    if (!botColumns.includes('worker_id')) db.exec('ALTER TABLE bots ADD COLUMN worker_id TEXT');
    if (!botColumns.includes('container_id')) db.exec('ALTER TABLE bots ADD COLUMN container_id TEXT');
  }

  db.exec(schema);
  const orderColumns = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
  for (const [name, type] of [
    ['payment_method', 'TEXT'],
    ['payment_reference', 'TEXT'],
    ['payment_url', 'TEXT'],
    ['qr_string', 'TEXT'],
    ['va_number', 'TEXT']
  ]) {
    if (!orderColumns.includes(name)) db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${type}`);
  }
  // Cek setelah schema dijalankan: pada database baru kolom sudah dibuat
  // oleh CREATE TABLE, sehingga ALTER TABLE akan error duplicate column.
  const userColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userColumns.includes('plan_selected')) {
    db.exec('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 0');
    db.exec('UPDATE users SET plan_selected = 1');
  }
  if (!userColumns.includes('session_version')) {
    db.exec('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0');
  }
  const userColumnsAfterSchema = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userColumnsAfterSchema.includes('discord_id')) {
    db.exec('ALTER TABLE users ADD COLUMN discord_id TEXT');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_discord_id ON users(discord_id) WHERE discord_id IS NOT NULL');
  db.close();
  console.log(`SQLite database siap: ${dbPath}`);
}
