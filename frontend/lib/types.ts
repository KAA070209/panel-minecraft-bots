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

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  plan: string;
  botLimit: number;
  active: boolean;
  notificationEnabled: boolean;
  createdAt: string;
}

export interface MinecraftServer {
  id: string;
  name: string;
  host: string;
  port: number;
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
