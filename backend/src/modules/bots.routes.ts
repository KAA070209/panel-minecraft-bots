import { Router } from 'express';
import { BotManager, sanitizeUsername } from '../bots/BotManager';
import { store } from '../db/store';
import { requireAuth } from '../lib/auth';
import { encryptSecret } from '../lib/crypto';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { botView, publicServer } from '../lib/views';
import { botSchema, botSchemaPartial, commandSchema } from '../lib/validation';
import type { AuthedRequest } from '../types';

function toInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function createBotRoutes(manager: BotManager): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const bots = await store.listBots(req.user!.id);
      const servers = await store.listServers(req.user!.id);
      const serverMap = new Map(servers.map((server) => [server.id, server.name]));
      res.json({
        bots: bots.map((bot) => botView(bot, { serverName: serverMap.get(bot.serverId || '') ?? null }))
      });
    })
  );

  router.post(
    '/command-all',
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(commandSchema, req.body);
      res.json(await manager.commandAll(input.line, req.user!.id));
    })
  );

  router.post(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(botSchema, req.body);
      const userId = req.user!.id;
      const owner = await store.findUserById(userId);
      if (!owner) throw notFound('User tidak ditemukan');
      if (!owner.active) throw badRequest('Akun dinonaktifkan');
      if (!owner.planSelected) throw badRequest('Pilih paket terlebih dahulu sebelum membuat bot.', 'PLAN_REQUIRED');
      if ((await store.countBots(userId)) >= owner.botLimit) {
        throw conflict(`Bot limit tercapai (${owner.botLimit}). Hapus bot lama atau upgrade paket.`, 'BOT_LIMIT_REACHED');
      }

      let host = input.host;
      let port = input.port;
      let edition = input.edition;
      let minecraftVersion = input.minecraftVersion;
      let serverId: string | null = input.serverId || null;
      if (serverId) {
        const server = await store.getServer(userId, serverId);
        if (!server) throw notFound('Server tersimpan tidak ditemukan');
        host = server.host;
        port = server.port;
        edition = server.edition;
        minecraftVersion = server.minecraftVersion;
      }
      if (!host) throw badRequest('Host server wajib diisi', 'HOST_REQUIRED');

      const bot = await store.createBot({
        userId,
        name: input.name,
        serverId,
        workerId: null,
        containerId: null,
        host,
        port,
        edition,
        minecraftVersion,
        authMode: input.authMode,
        username: input.username || sanitizeUsername(input.name),
        passwordCipher: encryptSecret(input.password || null),
        status: 'CREATED',
        statusDetail: {},
        pid: null,
        controlPort: null,
        controlToken: null,
        startedAt: null,
        totalUptimeMs: 0
      });
      await store.addSystemLog('INFO', `Bot dibuat: ${bot.name}`, { botId: bot.id, userId });
      res.status(201).json({ bot: await manager.view(bot.id) });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const bot = await store.getBot(req.params.id, req.user!.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      res.json({ bot: await manager.view(bot.id) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const existing = await store.getBot(req.params.id, req.user!.id);
      if (!existing) throw notFound('Bot tidak ditemukan');
      const input = parseBody(botSchemaPartial, req.body);
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.authMode !== undefined) patch.auth_mode = input.authMode;
      if (input.username !== undefined) patch.username = input.username;
      if (input.password !== undefined) patch.password_cipher = encryptSecret(input.password || null);
      if (input.serverId !== undefined) {
        if (input.serverId) {
          const server = await store.getServer(req.user!.id, input.serverId);
          if (!server) throw notFound('Server tersimpan tidak ditemukan');
          patch.server_id = server.id;
          patch.host = server.host;
          patch.port = server.port;
          patch.edition = server.edition;
          patch.minecraft_version = server.minecraftVersion;
        } else {
          patch.server_id = null;
        }
      }
      if (input.host !== undefined && !patch.host) patch.host = input.host;
      if (input.port !== undefined && !patch.port) patch.port = input.port;
      if (input.edition !== undefined && !patch.edition) patch.edition = input.edition;
      if (input.minecraftVersion !== undefined && !patch.minecraft_version) {
        patch.minecraft_version = input.minecraftVersion;
      }
      await store.updateBot(existing.id, patch);
      res.json({ bot: await manager.view(existing.id) });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const bot = await store.getBot(req.params.id, req.user!.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      await manager.stop(bot.id, 'bot dihapus');
      await store.deleteBot(bot.id);
      await store.addSystemLog('WARN', `Bot dihapus: ${bot.name}`, { botId: bot.id, userId: req.user!.id });
      res.json({ ok: true });
    })
  );

  router.post(
    '/:id/start',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({ bot: await manager.start(req.params.id, req.user!.id) });
    })
  );

  router.post(
    '/:id/stop',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({ bot: await manager.stop(req.params.id, 'dimatikan dari panel') });
    })
  );

  router.post(
    '/:id/restart',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({ bot: await manager.restart(req.params.id, req.user!.id) });
    })
  );

  router.get(
    '/:id/status',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({ bot: await manager.status(req.params.id, req.user!.id) });
    })
  );

  router.get(
    '/:id/logs',
    asyncHandler(async (req: AuthedRequest, res) => {
      const bot = await store.getBot(req.params.id, req.user!.id);
      if (!bot) throw notFound('Bot tidak ditemukan');
      const logs = await store.listBotLogs(bot.id, toInt(req.query.limit, 200));
      res.json({ logs });
    })
  );

  router.post(
    '/:id/command',
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(commandSchema, req.body);
      res.json(await manager.command(req.params.id, input.line, req.user!.id));
    })
  );

  return router;
}

export function createStatsRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json(await store.statsForUser(req.user!.id));
    })
  );
  return router;
}

export function createServersPublicRoute(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const servers = await store.listServers(req.user!.id);
      res.json({ servers: servers.map(publicServer) });
    })
  );
  return router;
}
