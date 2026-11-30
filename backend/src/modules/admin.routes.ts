import { Router } from 'express';
import type { BotManager } from '../bots/BotManager';
import { store } from '../db/store';
import { requireAdmin, requireAuth } from '../lib/auth';
import { encryptSecret } from '../lib/crypto';
import { asyncHandler, badRequest, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { getPlan } from '../lib/plans';
import { realtime } from '../realtime/ws';
import { botView, publicUser } from '../lib/views';
import { adminUserSchema, commandSchema, proxyPoolBulkSchema, proxyPoolEntrySchema, proxyPoolUpdateSchema } from '../lib/validation';

export function createAdminRoutes(manager: BotManager): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get(
    '/overview',
    asyncHandler(async (_req, res) => {
      res.json(await store.overview());
    })
  );

  router.post(
    '/announce',
    asyncHandler(async (req, res) => {
      const body = req.body as { title?: string; message?: string } | undefined;
      const title = String(body?.title || 'Pengumuman').trim().slice(0, 120) || 'Pengumuman';
      const message = String(body?.message || '').trim().slice(0, 2000);
      if (!message) throw badRequest('Pesan pengumuman wajib diisi');
      realtime.broadcastAll('announcement', { title, message, at: new Date().toISOString() });
      await store.addSystemLog('INFO', `Pengumuman dikirim admin: ${title}`, { messagePreview: message.slice(0, 200) });
      res.json({ ok: true });
    })
  );

  router.get(
    '/users',
    asyncHandler(async (_req, res) => {
      const users = await store.listUsers();
      res.json({ users: users.map(publicUser) });
    })
  );

  router.patch(
    '/users/:id',
    asyncHandler(async (req, res) => {
      const input = parseBody(adminUserSchema, req.body);
      const patch: Record<string, unknown> = {};
      if (input.active !== undefined) patch.active = input.active;
      if (input.role !== undefined) patch.role = input.role;
      if (input.plan !== undefined) {
        const plan = getPlan(input.plan);
        patch.plan = input.plan;
        patch.plan_selected = true;
        if (input.botLimit === undefined && plan) patch.bot_limit = plan.botLimit;
      }
      if (input.botLimit !== undefined) patch.bot_limit = input.botLimit;
      if (input.allowedIps !== undefined) patch.allowed_ips = input.allowedIps;
      if (input.proxyEnabled !== undefined) patch.proxy_enabled = input.proxyEnabled;
      if (input.proxyType !== undefined) patch.proxy_type = input.proxyType;
      if (input.proxyHost !== undefined) patch.proxy_host = input.proxyHost;
      if (input.proxyPort !== undefined) patch.proxy_port = input.proxyPort;
      if (input.proxyUsername !== undefined) patch.proxy_username = input.proxyUsername;
      if (input.proxyPassword !== undefined) {
        const value = input.proxyPassword;
        patch.proxy_password_cipher = value && String(value).length > 0 ? encryptSecret(String(value)) : null;
      }

      const target = await store.findUserById(req.params.id);
      if (!target) throw notFound('User tidak ditemukan');
      const proxyEnabled = input.proxyEnabled ?? target.proxyEnabled;
      const proxyHost = input.proxyHost !== undefined ? input.proxyHost : target.proxyHost;
      const proxyPort = input.proxyPort !== undefined ? input.proxyPort : target.proxyPort;
      if (proxyEnabled && (!proxyHost || !proxyPort)) {
        throw badRequest('Host dan port proxy wajib diisi saat proxy diaktifkan', 'PROXY_CONFIG_REQUIRED');
      }

      const user = await store.updateUser(req.params.id, patch);
      if (!user) throw notFound('User tidak ditemukan');

      const proxyTouched = [input.proxyEnabled, input.proxyType, input.proxyHost, input.proxyPort, input.proxyUsername, input.proxyPassword].some((v) => v !== undefined);
      if (proxyTouched) await store.unassignProxyPoolForUser(user.id);

      if (input.plan !== undefined || input.botLimit !== undefined) {
        const worker = await store.findWorkerByUserId(user.id);
        if (worker) {
          await store.updateWorker(worker.id, { max_bots: user.botLimit });
        } else {
          await store.createWorker({
            userId: user.id,
            name: `Worker ${user.name}`,
            maxBots: user.botLimit,
            status: 'OFFLINE'
          });
        }
      }

      if (input.active === false) {
        for (const bot of await store.listBots(user.id)) {
          try {
            await manager.stop(bot.id, 'user dinonaktifkan admin');
          } catch {
            // abaikan bot yang sudah mati
          }
        }
      }
      await store.addSystemLog('INFO', `User diperbarui admin: ${user.email}`, { userId: user.id, patch });
      res.json({ user: publicUser(await store.findUserById(user.id) || user) });
    })
  );

  router.get(
    '/bots',
    asyncHandler(async (_req, res) => {
      const bots = await store.listBots();
      const users = await store.listUsers();
      const userMap = new Map(users.map((user) => [user.id, publicUser(user)]));
      const result = [];
      for (const bot of bots) {
        const server = bot.serverId ? await store.getServer(bot.userId, bot.serverId) : null;
        result.push(
          botView(bot, {
            serverName: server?.name ?? null,
            owner: userMap.get(bot.userId)
          })
        );
      }
      res.json({ bots: result });
    })
  );

  router.post(
    '/bots/:id/stop',
    asyncHandler(async (req, res) => {
      res.json({ bot: await manager.stop(req.params.id, 'dimatikan admin') });
    })
  );

  router.post(
    '/bots/:id/restart',
    asyncHandler(async (req, res) => {
      res.json({ bot: await manager.restart(req.params.id) });
    })
  );

  router.delete(
    '/bots/:id',
    asyncHandler(async (req, res) => {
      const bot = await store.getBot(req.params.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      await manager.stop(bot.id, 'bot dihapus admin');
      await store.deleteBot(bot.id);
      res.json({ ok: true });
    })
  );

  router.get(
    '/logs',
    asyncHandler(async (req, res) => {
      const limit = Number(req.query.limit);
      const offset = Number(req.query.offset);
      const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 200;
      const safeOffset = Number.isFinite(offset) && offset >= 0 ? offset : 0;
      const [logs, total] = await Promise.all([
        store.listSystemLogs(safeLimit, safeOffset),
        store.countSystemLogs()
      ]);
      res.json({ logs, total, limit: safeLimit, offset: safeOffset });
    })
  );

  router.get(
    '/workers',
    asyncHandler(async (req, res) => {
      const limit = Number(req.query.limit);
      const offset = Number(req.query.offset);
      const hasLimit = Number.isFinite(limit) && limit > 0;
      const safeLimit = hasLimit ? limit : undefined;
      const safeOffset = Number.isFinite(offset) && offset >= 0 ? offset : 0;
      const [workers, total] = await Promise.all([
        store.listWorkers(safeLimit, safeOffset),
        store.countWorkers()
      ]);
      const { workerView } = await import('../lib/views');
      res.json({ workers: workers.map(workerView), total, limit: safeLimit ?? total, offset: safeOffset });
    })
  );

  router.post(
    '/bots/:id/start',
    asyncHandler(async (req, res) => {
      const bot = await store.getBot(req.params.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      const owner = await store.findUserById(bot.userId);
      if (!owner?.active) throw badRequest('Owner bot tidak aktif');
      res.json({ bot: await manager.start(bot.id, owner.id, true) });
    })
  );

  router.get(
    '/bots/:id',
    asyncHandler(async (req, res) => {
      const bot = await store.getBot(req.params.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      const server = bot.serverId ? await store.getServer(bot.userId, bot.serverId) : null;
      const worker = bot.workerId ? await store.getWorker(bot.workerId) : null;
      const owner = await store.findUserById(bot.userId);
      const { publicUser } = await import('../lib/views');
      res.json({
        bot: {
          ...await manager.view(req.params.id),
          owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : undefined,
          serverName: server?.name ?? null,
          workerName: worker?.name ?? null
        }
      });
    })
  );

  router.get(
    '/bots/:id/logs',
    asyncHandler(async (req, res) => {
      const bot = await store.getBot(req.params.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      const limit = Number(req.query.limit);
      const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 200;
      const logs = await store.listBotLogs(bot.id, safeLimit);
      res.json({ logs });
    })
  );

  router.post(
    '/bots/:id/command',
    asyncHandler(async (req, res) => {
      const input = parseBody(commandSchema, req.body);
      res.json(await manager.command(req.params.id, input.line));
    })
  );

  router.post(
    '/broadcast-command',
    asyncHandler(async (req, res) => {
      const input = parseBody(commandSchema, req.body);
      res.json(await manager.commandAll(input.line));
    })
  );

  const proxyPoolView = (entry: Awaited<ReturnType<typeof store.listProxyPool>>[number]) => ({
    id: entry.id,
    type: entry.type,
    host: entry.host,
    port: entry.port,
    username: entry.username,
    hasPassword: Boolean(entry.passwordCipher),
    note: entry.note,
    enabled: entry.enabled,
    assignedUserId: entry.assignedUserId,
    assignedUserName: entry.assignedUserName,
    assignedUserEmail: entry.assignedUserEmail,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt
  });

  const parseProxyLine = (line: string, defaultType: 'socks4' | 'socks5') => {
    const raw = line.trim();
    if (!raw || raw.startsWith('#')) return null;

    // URL format: socks5://user:pass@host:port
    try {
      if (/^[a-z0-9+.-]+:\/\//i.test(raw)) {
        const url = new URL(raw);
        const proto = url.protocol.replace(':', '').toLowerCase();
        if (proto !== 'socks4' && proto !== 'socks5') return null;
        const port = Number(url.port);
        if (!url.hostname || !Number.isFinite(port) || port < 1 || port > 65535) return null;
        return {
          type: proto as 'socks4' | 'socks5',
          host: url.hostname,
          port,
          username: url.username ? decodeURIComponent(url.username) : null,
          password: url.password ? decodeURIComponent(url.password) : null
        };
      }
    } catch {
      // fall through
    }

    // user:pass@host:port
    const at = raw.lastIndexOf('@');
    if (at > 0 && at < raw.length - 1) {
      const auth = raw.slice(0, at);
      const hostPort = raw.slice(at + 1);
      const authParts = auth.split(':');
      const hpParts = hostPort.split(':');
      if (hpParts.length >= 2) {
        const host = hpParts[0]?.trim();
        const port = Number(hpParts[1]);
        const username = authParts[0]?.trim() || null;
        const password = authParts.slice(1).join(':') || null;
        if (host && Number.isFinite(port) && port >= 1 && port <= 65535) {
          return { type: defaultType, host, port, username, password };
        }
      }
    }

    // host:port or host:port:user:pass
    const parts = raw.split(':').map((p) => p.trim());
    if (parts.length >= 2) {
      const host = parts[0];
      const port = Number(parts[1]);
      if (host && Number.isFinite(port) && port >= 1 && port <= 65535) {
        return {
          type: defaultType,
          host,
          port,
          username: parts[2] || null,
          password: parts.length > 3 ? parts.slice(3).join(':') : (parts[3] || null)
        };
      }
    }

    return null;
  };

  router.get(
    '/proxy-pool',
    asyncHandler(async (_req, res) => {
      const entries = await store.listProxyPool();
      res.json({ proxies: entries.map(proxyPoolView) });
    })
  );

  router.post(
    '/proxy-pool',
    asyncHandler(async (req, res) => {
      const input = parseBody(proxyPoolEntrySchema, req.body);
      const entry = await store.createProxyPoolEntry({
        type: input.type,
        host: input.host,
        port: input.port,
        username: input.username ?? null,
        passwordCipher: input.password ? encryptSecret(input.password) : null,
        note: input.note ?? null,
        enabled: input.enabled ?? true
      });
      const entries = await store.listProxyPool();
      const view = entries.find((e) => e.id === entry.id);
      res.status(201).json({ proxy: view ? proxyPoolView(view) : null });
    })
  );

  router.post(
    '/proxy-pool/bulk',
    asyncHandler(async (req, res) => {
      const input = parseBody(proxyPoolBulkSchema, req.body);
      const lines = input.entries.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const created: string[] = [];
      const errors: string[] = [];
      for (const line of lines) {
        const parsed = parseProxyLine(line, input.type);
        if (!parsed || !parsed.host || !Number.isFinite(parsed.port) || parsed.port < 1 || parsed.port > 65535) {
          errors.push(line);
          continue;
        }
        const entry = await store.createProxyPoolEntry({
          type: parsed.type,
          host: parsed.host,
          port: parsed.port,
          username: parsed.username ?? null,
          passwordCipher: parsed.password ? encryptSecret(parsed.password) : null,
          note: null,
          enabled: input.enabled
        });
        created.push(entry.id);
      }
      const entries = await store.listProxyPool();
      res.status(201).json({ created: created.length, errors, proxies: entries.map(proxyPoolView) });
    })
  );

  router.patch(
    '/proxy-pool/:id',
    asyncHandler(async (req, res) => {
      const input = parseBody(proxyPoolUpdateSchema, req.body);
      const existing = await store.getProxyPoolEntry(req.params.id);
      if (!existing) throw notFound('Proxy tidak ditemukan');

      const oldAssignedUserId = existing.assignedUserId;
      const patch: Record<string, unknown> = {};
      if (input.type !== undefined) patch.type = input.type;
      if (input.host !== undefined) patch.host = input.host;
      if (input.port !== undefined) patch.port = input.port;
      if (input.username !== undefined) patch.username = input.username;
      if (input.note !== undefined) patch.note = input.note;
      if (input.enabled !== undefined) patch.enabled = input.enabled;
      if (input.clearPassword) patch.password_cipher = null;
      else if (input.password !== undefined) patch.password_cipher = input.password ? encryptSecret(input.password) : null;
      if (input.assignedUserId !== undefined) patch.assigned_user_id = input.assignedUserId;

      if (input.assignedUserId !== undefined) {
        if (input.assignedUserId) await store.unassignProxyPoolForUser(input.assignedUserId);
        if (oldAssignedUserId && oldAssignedUserId !== input.assignedUserId) {
          await execUnassignUserProxy(oldAssignedUserId);
        }
        if (input.assignedUserId === null && oldAssignedUserId) {
          await execUnassignUserProxy(oldAssignedUserId);
        }
      }

      const updated = await store.updateProxyPoolEntry(req.params.id, patch);
      if (!updated) throw notFound('Proxy tidak ditemukan');

      const fresh = await store.getProxyPoolEntry(req.params.id);
      if (fresh?.assignedUserId && fresh.enabled) {
        await store.applyProxyPoolEntryToUser(fresh.assignedUserId, fresh);
      }

      const entries = await store.listProxyPool();
      const view = entries.find((e) => e.id === updated.id);
      res.json({ proxy: view ? proxyPoolView(view) : null });
    })
  );

  async function execUnassignUserProxy(userId: string) {
    await store.updateUser(userId, { proxy_enabled: false, proxy_host: null, proxy_port: null, proxy_username: null, proxy_password_cipher: null });
  }

  router.delete(
    '/proxy-pool/:id',
    asyncHandler(async (req, res) => {
      const existing = await store.getProxyPoolEntry(req.params.id);
      if (!existing) throw notFound('Proxy tidak ditemukan');
      await store.deleteProxyPoolEntry(req.params.id);
      res.json({ ok: true });
    })
  );

  router.post(
    '/proxy-pool/assign/:userId',
    asyncHandler(async (req, res) => {
      const user = await store.findUserById(req.params.userId);
      if (!user) throw notFound('User tidak ditemukan');
      const assigned = await store.assignProxyFromPool(user.id);
      const freshUser = await store.findUserById(user.id);
      res.json({ ok: Boolean(assigned), proxy: assigned, user: freshUser ? publicUser(freshUser) : null });
    })
  );

  router.post(
    '/proxy-pool/assign-all',
    asyncHandler(async (_req, res) => {
      const users = await store.listUsers();
      let assigned = 0;
      for (const user of users) {
        const before = await store.findUserById(user.id);
        if (!before) continue;
        const hadProxy = Boolean(before.proxyHost && before.proxyPort);
        const result = await store.assignProxyFromPool(user.id);
        if (result && !hadProxy) assigned += 1;
      }
      const entries = await store.listProxyPool();
      res.json({ assigned, proxies: entries.map(proxyPoolView) });
    })
  );

  return router;
}
