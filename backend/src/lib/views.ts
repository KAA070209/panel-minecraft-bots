import type { BotRecord, BotView, PublicUser, ServerRecord, UserRecord } from '../types';

export function publicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    plan: user.plan,
    botLimit: user.botLimit,
    active: user.active,
    notificationEnabled: user.notificationEnabled,
    createdAt: user.createdAt
  };
}

export function publicServer(server: ServerRecord): Omit<ServerRecord, 'userId'> {
  const { userId: _userId, ...rest } = server;
  return rest;
}

export function botView(
  bot: BotRecord,
  options: { uptimeMs?: number; serverName?: string | null; owner?: PublicUser } = {}
): BotView {
  const { passwordCipher: _passwordCipher, controlToken: _controlToken, userId: _userId, ...rest } = bot;
  const liveUptime =
    options.uptimeMs ??
    ((bot.status === 'ONLINE' || bot.status === 'STARTING') && bot.startedAt
      ? Math.max(0, Date.now() - new Date(bot.startedAt).getTime())
      : 0);
  return {
    ...rest,
    uptimeMs: bot.totalUptimeMs + liveUptime,
    serverName: options.serverName ?? null,
    owner: options.owner
      ? { id: options.owner.id, name: options.owner.name, email: options.owner.email }
      : undefined
  };
}
