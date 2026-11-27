import type { Request } from 'express';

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

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  plan: string;
  botLimit: number;
  active: boolean;
  notificationEnabled: boolean;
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
  active: boolean;
  notificationEnabled: boolean;
  createdAt: string;
}

export interface ServerRecord {
  id: string;
  userId: string;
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
  [key: string]: unknown;
}

export interface BotRecord {
  id: string;
  userId: string;
  name: string;
  serverId: string | null;
  host: string;
  port: number;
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
