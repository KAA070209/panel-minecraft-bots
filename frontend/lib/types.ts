export type Role = 'USER' | 'ADMIN';
export type BotStatus =
  | 'CREATED'
  | 'STARTING'
  | 'ONLINE'
  | 'STOPPING'
  | 'STOPPED'
  | 'RESTARTING'
  | 'ERROR';
export type AuthMode = 'offline' | 'microsoft';
export type MinecraftEdition = 'java' | 'bedrock';

export interface User {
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
  discordId?: string | null;
  proxyEnabled: boolean;
  proxyType: 'socks4' | 'socks5';
  proxyHost: string | null;
  proxyPort: number | null;
  proxyUsername: string | null;
  proxyPasswordSet: boolean;
  createdAt: string;
}

export interface MinecraftServer {
  id: string;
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
  uptime?: number;
  lastReason?: string;
  [key: string]: unknown;
}

export interface Bot {
  id: string;
  name: string;
  serverId: string | null;
  serverName?: string | null;
  host: string;
  port: number;
  edition: MinecraftEdition;
  minecraftVersion: string;
  authMode: AuthMode;
  username: string;
  status: BotStatus;
  statusDetail: BotStatusDetail;
  pid: number | null;
  startedAt: string | null;
  totalUptimeMs: number;
  uptimeMs: number;
  createdAt: string;
  updatedAt: string;
  owner?: { id: string; name: string; email: string };
}

export interface BotLog {
  id: string;
  botId: string;
  level: string;
  message: string;
  createdAt: string;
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

export interface WorkerInfo {
  id: string;
  name: string;
  status: string;
  bots: number;
  cpuUsage: number;
  ramUsage: number;
}

export interface ProxyPoolEntry {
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

export interface SystemLog {
  id: string;
  level: string;
  message: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface ControlResult {
  ok: boolean;
  command?: string;
  targets?: string[];
  results?: Array<{ name: string; ok: boolean; lines: string[] }>;
  error?: string;
}

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export interface PaymentOrder {
  id: string;
  userId: string;
  plan: string;
  amount: number;
  status: OrderStatus;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentUrl: string | null;
  qrString: string | null;
  vaNumber: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentCheckout {
  order: PaymentOrder;
  paymentUrl: string | null;
  qrString: string | null;
  vaNumber: string | null;
  reference: string | null;
  amount: number;
}

export interface PaymentStatusResponse {
  order: PaymentOrder;
  verificationError: string | null;
}
