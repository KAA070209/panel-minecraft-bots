import type { BotRecord, BotView, PublicUser, ServerRecord, UserRecord, WorkerRecord, WorkerView } from '../types';

export function publicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    plan: user.plan,
    botLimit: user.botLimit,
    planSelected: user.planSelected,
    active: user.active,
    notificationEnabled: user.notificationEnabled,
    emailVerified: user.emailVerified,
    allowedIps: user.allowedIps,
    lastIp: user.lastIp,
    discordId: user.discordId,
    proxyEnabled: user.proxyEnabled,
    proxyType: user.proxyType,
    proxyHost: user.proxyHost,
    proxyPort: user.proxyPort,
    proxyUsername: user.proxyUsername,
    proxyPasswordSet: Boolean(user.proxyPasswordCipher),
    createdAt: user.createdAt
  };
}

export function publicServer(server: ServerRecord): Omit<ServerRecord, 'userId'> {
  const { userId: _userId, ...rest } = server;
  return rest;
}

export function workerView(worker: WorkerRecord): WorkerView {
  return {
    id: worker.id,
    userId: worker.userId,
    name: worker.name,
    status: worker.status,
    host: worker.host,
    maxBots: worker.maxBots,
    activeBots: worker.activeBots,
    cpuUsage: worker.cpuUsage,
    memoryUsage: worker.memoryUsage,
    lastHeartbeat: worker.lastHeartbeat,
    createdAt: worker.createdAt,
    updatedAt: worker.updatedAt
  };
}

export function botView(
  bot: BotRecord,
  options: { uptimeMs?: number; serverName?: string | null; workerName?: string | null; owner?: PublicUser } = {}
): BotView {
  const { passwordCipher: _passwordCipher, controlToken: _controlToken, userId: _userId, ...rest } = bot;
  const liveUptime =
    options.uptimeMs ??
    ((bot.status === 'ONLINE' || bot.status === 'STARTING' || bot.status === 'RECOVERING') && bot.startedAt
      ? Math.max(0, Date.now() - new Date(bot.startedAt).getTime())
      : 0);
  return {
    ...rest,
    uptimeMs: bot.totalUptimeMs + liveUptime,
    serverName: options.serverName ?? null,
    workerName: options.workerName ?? null,
    owner: options.owner
      ? { id: options.owner.id, name: options.owner.name, email: options.owner.email }
      : undefined
  };
}
