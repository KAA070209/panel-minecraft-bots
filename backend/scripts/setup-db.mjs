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
    await pool.query(schema);
    console.log('PostgreSQL schema siap.');
  } finally {
    await pool.end();
  }
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(backendDir, rawUrl.replace(/^file:/i, '') || './data/minebotpanel.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(schema);
  db.close();
  console.log(`SQLite database siap: ${dbPath}`);
}
