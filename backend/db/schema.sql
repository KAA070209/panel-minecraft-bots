-- MineBotPanel schema. Works on PostgreSQL and SQLite (TEXT ids/timestamps, INTEGER booleans).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER',
  plan TEXT NOT NULL DEFAULT 'free',
  bot_limit INTEGER NOT NULL DEFAULT 1,
  plan_selected INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  notification_enabled INTEGER NOT NULL DEFAULT 1,
  email_verified INTEGER NOT NULL DEFAULT 0,
  email_verified_at TEXT,
  session_version INTEGER NOT NULL DEFAULT 0,
  allowed_ips TEXT NOT NULL DEFAULT '[]',
  last_ip TEXT,
  discord_id TEXT,
  proxy_enabled INTEGER NOT NULL DEFAULT 0,
  proxy_type TEXT NOT NULL DEFAULT 'socks5',
  proxy_host TEXT,
  proxy_port INTEGER,
  proxy_username TEXT,
  proxy_password_cipher TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS servers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL,
  edition TEXT NOT NULL DEFAULT 'java',
  minecraft_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Discord OAuth: satu akun Discord hanya bisa ditautkan ke satu user panel.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_discord_id ON users(discord_id) WHERE discord_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_servers_user ON servers(user_id);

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
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_workers_status ON workers(status);

CREATE TABLE IF NOT EXISTS bots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  server_id TEXT,
  worker_id TEXT,
  container_id TEXT,
  host TEXT NOT NULL,
  port INTEGER NOT NULL,
  edition TEXT NOT NULL DEFAULT 'java',
  minecraft_version TEXT NOT NULL,
  auth_mode TEXT NOT NULL DEFAULT 'offline',
  username TEXT NOT NULL,
  password_cipher TEXT,
  status TEXT NOT NULL DEFAULT 'CREATED',
  status_detail TEXT NOT NULL DEFAULT '{}',
  pid INTEGER,
  control_port INTEGER,
  control_token TEXT,
  started_at TEXT,
  total_uptime_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE SET NULL,
  FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_bots_user ON bots(user_id);
CREATE INDEX IF NOT EXISTS idx_bots_status ON bots(status);
CREATE INDEX IF NOT EXISTS idx_bots_worker ON bots(worker_id);

CREATE TABLE IF NOT EXISTS bot_logs (
  id TEXT PRIMARY KEY,
  bot_id TEXT NOT NULL,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (bot_id) REFERENCES bots(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bot_logs_bot ON bot_logs(bot_id, created_at);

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
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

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
);

CREATE INDEX IF NOT EXISTS idx_email_otps_user ON email_verification_otps(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_email_otps_email ON email_verification_otps(email);

-- Pendaftaran pending: akun dibuat hanya setelah OTP terverifikasi.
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
);

CREATE INDEX IF NOT EXISTS idx_pending_registrations_email ON pending_registrations(email);

-- Persetujuan login dari IP/perangkat baru. Token disimpan terenkripsi untuk
-- bisa dikirim ulang; hash-nya dipakai untuk mencocokkan tautan email.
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
);

CREATE INDEX IF NOT EXISTS idx_login_approvals_user ON login_approvals(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_login_approvals_status ON login_approvals(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_login_approvals_token ON login_approvals(token_hash);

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
);

CREATE INDEX IF NOT EXISTS idx_proxy_pool_assigned ON proxy_pool(assigned_user_id);
CREATE INDEX IF NOT EXISTS idx_proxy_pool_enabled ON proxy_pool(enabled);

CREATE TABLE IF NOT EXISTS system_logs (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_system_logs_created ON system_logs(created_at);
