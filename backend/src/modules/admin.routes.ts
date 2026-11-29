import { Router } from 'express';
import type { BotManager } from '../bots/BotManager';
import { store } from '../db/store';
import { requireAdmin, requireAuth } from '../lib/auth';
import { encryptSecret } from '../lib/crypto';
import { asyncHandler, badRequest, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { getPlan } from '../lib/plans';
import { botView, publicUser } from '../lib/views';
import { adminUserSchema, commandSchema } from '../lib/validation';

export function createAdminRoutes(manager: BotManager): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get(
    '/overview',
    asyncHandler(async (_req, res) => {
      res.json(await store.overview());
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

  return router;
}
