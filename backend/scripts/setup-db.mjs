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
    // Database lama: lengkapi kolom users SEBELUM schema.sql dijalankan, karena
    // schema membuat indeks unik pada users(discord_id) dan akan gagal jika
    // kolom tersebut belum ada.
    if (table.rowCount) {
      const userCols = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users'"
      );
      const userNames = new Set(userCols.rows.map((r) => r.column_name));
      for (const [name, sql] of [
        ['discord_id', 'ALTER TABLE users ADD COLUMN discord_id TEXT'],
        ['session_version', 'ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0'],
        ['allowed_ips', "ALTER TABLE users ADD COLUMN allowed_ips TEXT NOT NULL DEFAULT '[]'"],
        ['last_ip', 'ALTER TABLE users ADD COLUMN last_ip TEXT'],
        ['proxy_enabled', 'ALTER TABLE users ADD COLUMN proxy_enabled INTEGER NOT NULL DEFAULT 0'],
        ['proxy_type', "ALTER TABLE users ADD COLUMN proxy_type TEXT NOT NULL DEFAULT 'socks5'"],
        ['proxy_host', 'ALTER TABLE users ADD COLUMN proxy_host TEXT'],
        ['proxy_port', 'ALTER TABLE users ADD COLUMN proxy_port INTEGER'],
        ['proxy_username', 'ALTER TABLE users ADD COLUMN proxy_username TEXT'],
        ['proxy_password_cipher', 'ALTER TABLE users ADD COLUMN proxy_password_cipher TEXT']
      ]) {
        if (!userNames.has(name)) await pool.query(sql);
      }
      // Baris yang sudah ada dianggap sudah memilih paket.
      if (!userNames.has('plan_selected')) {
        await pool.query('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 0');
        await pool.query('UPDATE users SET plan_selected = 1');
      }
    }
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
      if (!names.has('edition')) await pool.query("ALTER TABLE bots ADD COLUMN edition TEXT NOT NULL DEFAULT 'java'");
    }
    const serversTable = await pool.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'servers' LIMIT 1"
    );
    if (serversTable.rowCount) {
      const serverCols = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'servers'"
      );
      const names = new Set(serverCols.rows.map((r) => r.column_name));
      if (!names.has('edition')) await pool.query("ALTER TABLE servers ADD COLUMN edition TEXT NOT NULL DEFAULT 'java'");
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
    if (!botColumns.includes('edition')) db.exec("ALTER TABLE bots ADD COLUMN edition TEXT NOT NULL DEFAULT 'java'");
  }
  if (tableNames.includes('servers')) {
    const serverColumns = db.prepare('PRAGMA table_info(servers)').all().map((c) => c.name);
    if (!serverColumns.includes('edition')) db.exec("ALTER TABLE servers ADD COLUMN edition TEXT NOT NULL DEFAULT 'java'");
  }
  // Sama seperti PostgreSQL: kolom users harus ada sebelum schema.sql membuat
  // indeks unik pada discord_id.
  if (tableNames.includes('users')) {
    const userColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    for (const [name, sql] of [
      ['discord_id', 'ALTER TABLE users ADD COLUMN discord_id TEXT'],
      ['session_version', 'ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0'],
      ['allowed_ips', "ALTER TABLE users ADD COLUMN allowed_ips TEXT NOT NULL DEFAULT '[]'"],
      ['last_ip', 'ALTER TABLE users ADD COLUMN last_ip TEXT'],
      ['proxy_enabled', 'ALTER TABLE users ADD COLUMN proxy_enabled INTEGER NOT NULL DEFAULT 0'],
      ['proxy_type', "ALTER TABLE users ADD COLUMN proxy_type TEXT NOT NULL DEFAULT 'socks5'"],
      ['proxy_host', 'ALTER TABLE users ADD COLUMN proxy_host TEXT'],
      ['proxy_port', 'ALTER TABLE users ADD COLUMN proxy_port INTEGER'],
      ['proxy_username', 'ALTER TABLE users ADD COLUMN proxy_username TEXT'],
      ['proxy_password_cipher', 'ALTER TABLE users ADD COLUMN proxy_password_cipher TEXT']
    ]) {
      if (!userColumns.includes(name)) db.exec(sql);
    }
    // Baris yang sudah ada dianggap sudah memilih paket.
    if (!userColumns.includes('plan_selected')) {
      db.exec('ALTER TABLE users ADD COLUMN plan_selected INTEGER NOT NULL DEFAULT 0');
      db.exec('UPDATE users SET plan_selected = 1');
    }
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
  db.close();
  console.log(`SQLite database siap: ${dbPath}`);
}
