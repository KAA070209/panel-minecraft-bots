import type { Request } from 'express';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Raw body JSON, disimpan untuk kebutuhan verifikasi webhook. */
      rawBody?: Buffer;
    }
  }
}

export type Role = 'USER' | 'ADMIN';
export type BotStatus =
  | 'CREATED'
  | 'QUEUED'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'
  | 'STOPPED'
  | 'RESTARTING'
  | 'DISCONNECTED'
  | 'RECOVERING'
  | 'ERROR';
export type AuthMode = 'offline' | 'microsoft';
export type MinecraftEdition = 'java' | 'bedrock';
export type WorkerStatus = 'ONLINE' | 'BUSY' | 'OFFLINE' | 'DRAINING' | 'ERROR';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  plan: string;
  botLimit: number;
  planSelected: boolean;
  active: boolean;
  notificationEnabled: boolean;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  /** Naik setiap logout; JWT dengan versi lama otomatis ditolak. */
  sessionVersion: number;
  /** Daftar IP/CIDR yang diizinkan. Kosong = semua IP diizinkan. */
  allowedIps: string[];
  /** IP terakhir yang terdeteksi saat login/request terautentikasi. */
  lastIp: string | null;
  /** ID akun Discord yang ditautkan ke user ini (login Discord). */
  discordId: string | null;
  proxyEnabled: boolean;
  proxyType: 'socks4' | 'socks5';
  proxyHost: string | null;
  proxyPort: number | null;
  proxyUsername: string | null;
  proxyPasswordCipher: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  plan: string;
  botLimit: number;
  planSelected: boolean;
  active: boolean;
  notificationEnabled: boolean;
  emailVerified: boolean;
  allowedIps: string[];
  lastIp: string | null;
  discordId: string | null;
  proxyEnabled: boolean;
  proxyType: 'socks4' | 'socks5';
  proxyHost: string | null;
  proxyPort: number | null;
  proxyUsername: string | null;
  proxyPasswordSet: boolean;
  createdAt: string;
}

export type OtpPurpose = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

export type LoginApprovalStatus = 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED' | 'CONSUMED';
export type LoginApprovalReason = 'LOGIN' | 'SESSION';

export interface LoginApprovalRecord {
  id: string;
  userId: string;
  ip: string;
  userAgent: string | null;
  reason: LoginApprovalReason;
  tokenHash: string;
  tokenCipher: string | null;
  status: LoginApprovalStatus;
  resolvedAt: string | null;
  resolvedBy: 'EMAIL' | 'DASHBOARD' | null;
  expiresAt: string;
  notifiedAt: string;
  createdAt: string;
  updatedAt: string;
}

/** Versi aman untuk dikirim ke browser / WebSocket (tanpa token rahasia). */
export interface LoginApprovalView {
  id: string;
  ip: string;
  userAgent: string | null;
  reason: LoginApprovalReason;
  status: LoginApprovalStatus;
  expiresAt: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface EmailVerificationOtpRecord {
  id: string;
  userId: string;
  email: string;
  codeHash: string;
  purpose: OtpPurpose;
  expiresAt: string;
  consumedAt: string | null;
  attempts: number;
  createdAt: string;
}

/**
 * Pendaftaran yang masih menunggu OTP. User baru dibuat di tabel `users`
 * setelah kode OTP berhasil diverifikasi, supaya data akun tidak masuk
 * lebih awal dan tidak ada session yang bisa dipakai sebelum verifikasi.
 */
export interface PendingRegistrationRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServerRecord {
  id: string;
  userId: string;
  name: string;
  host: string;
  port: number;
  edition: MinecraftEdition;
  minecraftVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface BotStatusDetail {
  register?: string;
  joins?: number;
  version?: string;
  dimension?: string;
  position?: string;
  health?: number;
  food?: number;
  error?: string;
  [key: string]: unknown;
}

export interface ProxyPoolRecord {
  id: string;
  type: 'socks4' | 'socks5';
  host: string;
  port: number;
  username: string | null;
  passwordCipher: string | null;
  note: string | null;
  enabled: boolean;
  assignedUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProxyPoolView {
  id: string;
  type: 'socks4' | 'socks5';
  host: string;
  port: number;
  username: string | null;
  hasPassword: boolean;
  note: string | null;
  enabled: boolean;
  assignedUserId: string | null;
  assignedUserName?: string | null;
  assignedUserEmail?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkerRecord {
  id: string;
  userId: string | null;
  name: string;
  status: WorkerStatus;
  host: string;
  secretHash: string | null;
  maxBots: number;
  activeBots: number;
  cpuUsage: number;
  memoryUsage: number;
  lastHeartbeat: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkerView {
  id: string;
  userId: string | null;
  name: string;
  status: WorkerStatus;
  host: string;
  maxBots: number;
  activeBots: number;
  cpuUsage: number;
  memoryUsage: number;
  lastHeartbeat: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BotRecord {
  id: string;
  userId: string;
  name: string;
  serverId: string | null;
  workerId: string | null;
  containerId: string | null;
  host: string;
  port: number;
  edition: MinecraftEdition;
  minecraftVersion: string;
  authMode: AuthMode;
  username: string;
  passwordCipher: string | null;
  status: BotStatus;
  statusDetail: BotStatusDetail;
  pid: number | null;
  controlPort: number | null;
  controlToken: string | null;
  startedAt: string | null;
  totalUptimeMs: number;
  createdAt: string;
  updatedAt: string;
}

export interface BotView extends Omit<BotRecord, 'passwordCipher' | 'controlToken' | 'userId'> {
  uptimeMs: number;
  serverName?: string | null;
  workerName?: string | null;
  owner?: { id: string; name: string; email: string };
}

export interface BotLogRecord {
  id: string;
  botId: string;
  level: string;
  message: string;
  createdAt: string;
}

export interface SystemLogRecord {
  id: string;
  level: string;
  message: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export interface OrderRecord {
  id: string;
  userId: string;
  plan: string;
  amount: number;
  status: OrderStatus;
  /** Kode channel Duitku yang dipilih user (mis. SP, BC, OV). */
  paymentMethod: string | null;
  /** Reference transaksi dari Duitku. */
  paymentReference: string | null;
  /** Halaman pembayaran Duitku (berisi QR / VA / instruksi). */
  paymentUrl: string | null;
  /** QR string Duitku untuk metode QRIS. */
  qrString: string | null;
  vaNumber: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DuitkuTransactionStatus {
  merchantOrderId: string;
  reference: string | null;
  amount: number;
  statusCode: string;
  statusMessage: string;
}

export interface DashboardStats {
  totalBots: number;
  activeBots: number;
  offlineBots: number;
  totalUptimeMs: number;
}

export interface AdminOverview {
  totalUsers: number;
  activeUsers: number;
  totalBots: number;
  onlineBots: number;
  workers: number;
  cpuUsage: number;
  ramUsage: number;
}

export interface AuthedRequest extends Request {
  user?: PublicUser;
}
