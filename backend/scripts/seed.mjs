import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');
const rootDir = path.resolve(backendDir, '..');
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(backendDir, '.env') });

const rawUrl = process.env.DATABASE_URL || 'file:./data/minebotpanel.db';
const now = new Date().toISOString();
const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@minebotpanel.local';
const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin12345';
const userEmail = process.env.SEED_USER_EMAIL || 'demo@minebotpanel.local';
const userPassword = process.env.SEED_USER_PASSWORD || 'Demo12345';

const users = [
  { name: 'Administrator', email: adminEmail, password: adminPassword, role: 'ADMIN', botLimit: 20, plan: 'enterprise' },
  { name: 'Demo User', email: userEmail, password: userPassword, role: 'USER', botLimit: 5, plan: 'pro' }
];

if (/^postgres(ql)?:\/\//i.test(rawUrl)) {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: rawUrl });
  try {
    for (const u of users) {
      const hash = await bcrypt.hash(u.password, 10);
      await pool.query(
        `INSERT INTO users (id, name, email, password_hash, role, plan, bot_limit, plan_selected, active, notification_enabled, email_verified, email_verified_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,1,1,1,1,$8,$8,$8)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, plan = EXCLUDED.plan,
           bot_limit = EXCLUDED.bot_limit, plan_selected = 1, email_verified = 1, email_verified_at = EXCLUDED.email_verified_at, updated_at = EXCLUDED.updated_at`,
        [crypto.randomUUID(), u.name, u.email, hash, u.role, u.plan, u.botLimit, now]
      );
    }
  } finally {
    await pool.end();
  }
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(backendDir, rawUrl.replace(/^file:/i, '') || './data/minebotpanel.db');
  const db = new DatabaseSync(dbPath);
  for (const u of users) {
    const hash = await bcrypt.hash(u.password, 10);
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
    if (existing) {
      db.prepare('UPDATE users SET name = ?, role = ?, plan = ?, bot_limit = ?, plan_selected = 1, email_verified = 1, email_verified_at = ?, updated_at = ? WHERE email = ?')
        .run(u.name, u.role, u.plan, u.botLimit, now, now, u.email);
    } else {
      db.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, plan, bot_limit, plan_selected, active, notification_enabled, email_verified, email_verified_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 1, ?, ?, ?)`
      ).run(crypto.randomUUID(), u.name, u.email, hash, u.role, u.plan, u.botLimit, now, now, now);
    }
  }
  db.close();
}

console.log('Seed selesai:');
for (const u of users) console.log(`  ${u.role.padEnd(5)} ${u.email} / ${u.password}`);
