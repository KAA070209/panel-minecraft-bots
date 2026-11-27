import { Router } from 'express';
import type { BotManager } from '../bots/BotManager';
import { store } from '../db/store';
import { requireAdmin, requireAuth } from '../lib/auth';
import { asyncHandler, badRequest, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { botView, publicUser } from '../lib/views';
import { adminUserSchema } from '../lib/validation';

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
      if (input.botLimit !== undefined) patch.bot_limit = input.botLimit;
      if (input.plan !== undefined) patch.plan = input.plan;
      const user = await store.updateUser(req.params.id, patch);
      if (!user) throw notFound('User tidak ditemukan');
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
      res.json({ logs: await store.listSystemLogs(Number.isFinite(limit) && limit > 0 ? limit : 200) });
    })
  );

  router.get(
    '/workers',
    asyncHandler(async (_req, res) => {
      const overview = await store.overview();
      res.json({
        workers: [
          {
            id: 'local-worker-1',
            name: 'Local Process Worker',
            status: 'online',
            bots: overview.onlineBots,
            cpuUsage: overview.cpuUsage,
            ramUsage: overview.ramUsage
          }
        ]
      });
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

  return router;
}
