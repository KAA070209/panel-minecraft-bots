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

const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@minebotpanel.local';
const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin12345';

/**
 * Pastikan satu akun ADMIN tersedia.
 * Aman dijalankan berulang: tidak menimpa password admin yang sudah ada.
 */
export async function bootstrapAdmin() {
  const rawUrl = process.env.DATABASE_URL || 'file:./data/minebotpanel.db';
  const now = new Date().toISOString();

  if (/^postgres(ql)?:\/\//i.test(rawUrl)) {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: rawUrl });
    try {
      const existing = await pool.query(
        `SELECT id, email, role FROM users
         WHERE email = $1 OR role = 'ADMIN'
         ORDER BY (role = 'ADMIN') DESC, (email = $1) DESC
         LIMIT 1`,
        [adminEmail]
      );
      const row = existing.rows[0];
      if (row?.role === 'ADMIN') return { status: 'exists', email: row.email };

      if (row) {
        await pool.query(
          `UPDATE users SET role = 'ADMIN', plan = 'enterprise', bot_limit = 20,
             plan_selected = 1, active = 1, email_verified = 1,
             email_verified_at = COALESCE(email_verified_at, $1), updated_at = $1
           WHERE id = $2`,
          [now, row.id]
        );
        return { status: 'promoted', email: row.email };
      }

      const hash = await bcrypt.hash(adminPassword, 10);
      await pool.query(
        `INSERT INTO users (id, name, email, password_hash, role, plan, bot_limit,
           plan_selected, active, notification_enabled, email_verified,
           email_verified_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,'ADMIN','enterprise',20,1,1,1,1,$5,$5,$5)`,
        [crypto.randomUUID(), 'Administrator', adminEmail, hash, now]
      );
      return { status: 'created', email: adminEmail };
    } finally {
      await pool.end();
    }
  }

  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.resolve(backendDir, rawUrl.replace(/^file:/i, '') || './data/minebotpanel.db');
  const db = new DatabaseSync(dbPath);
  try {
    const row = db
      .prepare(
        `SELECT id, email, role FROM users
         WHERE email = ? OR role = 'ADMIN'
         ORDER BY (role = 'ADMIN') DESC, (email = ?) DESC
         LIMIT 1`
      )
      .get(adminEmail, adminEmail);

    if (row?.role === 'ADMIN') return { status: 'exists', email: row.email };

    if (row) {
      db.prepare(
        `UPDATE users SET role = 'ADMIN', plan = 'enterprise', bot_limit = 20,
           plan_selected = 1, active = 1, email_verified = 1,
           email_verified_at = COALESCE(email_verified_at, ?), updated_at = ?
         WHERE id = ?`
      ).run(now, now, row.id);
      return { status: 'promoted', email: row.email };
    }

    const hash = await bcrypt.hash(adminPassword, 10);
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, plan, bot_limit,
         plan_selected, active, notification_enabled, email_verified,
         email_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'ADMIN', 'enterprise', 20, 1, 1, 1, 1, ?, ?, ?)`
    ).run(crypto.randomUUID(), 'Administrator', adminEmail, hash, now, now, now);
    return { status: 'created', email: adminEmail };
  } finally {
    db.close();
  }
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const result = await bootstrapAdmin();
  const label =
    result.status === 'created'
      ? 'Admin dibuat'
      : result.status === 'promoted'
        ? 'Akun existing dipromosikan menjadi ADMIN'
        : 'Admin sudah ada';
  console.log(`${label}: ${result.email}`);
}
