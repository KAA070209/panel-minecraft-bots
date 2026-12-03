import { Router } from 'express';
import crypto from 'node:crypto';
import type { BotManager } from '../bots/BotManager';
import { env } from '../config/env';
import { store } from '../db/store';
import { requireAdmin, requireAuth } from '../lib/auth';
import { asyncHandler, badRequest, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { requireWorkerAuth, type WorkerAuthedRequest } from '../lib/workerAuth';
import { workerView } from '../lib/views';
import { workerHeartbeatSchema, workerRegisterSchema, workerStatusSchema, workerLogSchema } from '../lib/validation';
import type { WorkerStatus } from '../types';

function normalizeWorkerStatus(value: unknown): WorkerStatus {
  const raw = String(value || '').toUpperCase();
  if (raw === 'ONLINE' || raw === 'BUSY' || raw === 'OFFLINE' || raw === 'DRAINING' || raw === 'ERROR') return raw;
  return 'ONLINE';
}

export function createWorkerInternalRoutes(manager: BotManager): Router {
  const router = Router();
  router.use(requireWorkerAuth);

  router.post(
    '/register',
    asyncHandler(async (req: WorkerAuthedRequest, res) => {
      const input = parseBody(workerRegisterSchema, req.body);
      const now = new Date().toISOString();
      const id = input.id || crypto.randomUUID();
      const existing = await store.getWorker(id);
      const secretHash = String(req.headers['x-worker-secret'] || env.workerSecret);

      const owner = existing?.userId ? await store.findUserById(existing.userId) : null;
      const maxBots = owner ? owner.botLimit : input.maxBots;

      const worker = existing
        ? await store.updateWorker(id, {
            name: input.name,
            host: input.host,
            max_bots: maxBots,
            status: 'ONLINE',
            last_heartbeat: now,
            secret_hash: existing.secretHash || secretHash
          })
        : await store.createWorker({
            id,
            name: input.name,
            host: input.host,
            secretHash,
            maxBots: input.maxBots,
            status: 'ONLINE'
          });

      if (!worker) throw notFound('Worker tidak ditemukan');
      await manager.handleWorkerOnline(worker.id);
      await store.addSystemLog('INFO', `Worker terdaftar: ${worker.name}`, { workerId: worker.id, host: worker.host });
      res.status(existing ? 200 : 201).json({ worker: workerView(worker) });
    })
  );

  router.post(
    '/heartbeat',
    asyncHandler(async (req: WorkerAuthedRequest, res) => {
      const input = parseBody(workerHeartbeatSchema, req.body);
      const workerId = String(input.workerId || req.worker?.id || '').trim();
      if (!workerId) throw badRequest('workerId wajib diisi', 'WORKER_ID_REQUIRED');
      const worker = await store.getWorker(workerId);
      if (!worker) throw notFound('Worker tidak ditemukan');
      const wasOffline = worker.status === 'OFFLINE';

      const status = normalizeWorkerStatus(input.status);
      const activeBots = typeof input.activeBotCount === 'number' ? input.activeBotCount : worker.activeBots;
      const owner = worker.userId ? await store.findUserById(worker.userId) : null;
      const maxBots = owner
        ? owner.botLimit
        : typeof input.maxBotCount === 'number'
          ? input.maxBotCount
          : worker.maxBots;
      const updated = await store.updateWorker(workerId, {
        status: status === 'OFFLINE' ? 'OFFLINE' : status,
        cpu_usage: typeof input.cpuUsage === 'number' ? input.cpuUsage : worker.cpuUsage,
        memory_usage: typeof input.memoryUsage === 'number' ? input.memoryUsage : worker.memoryUsage,
        active_bots: activeBots,
        max_bots: maxBots,
        last_heartbeat: new Date().toISOString(),
        host: input.host || worker.host
      });

      if (wasOffline) await manager.handleWorkerOnline(workerId);

      if (Array.isArray(input.bots)) {
        for (const botStatus of input.bots) {
          if (!botStatus?.botId) continue;
          await manager.applyWorkerStatus(String(botStatus.botId), workerId, botStatus as Record<string, unknown>);
        }
      }

      res.json({ worker: updated ? workerView(updated) : null, ok: true });
    })
  );

  router.post(
    '/bots/:id/status',
    asyncHandler(async (req: WorkerAuthedRequest, res) => {
      const workerId = String(req.worker?.id || req.body?.workerId || '').trim();
      if (!workerId) throw badRequest('workerId wajib diisi', 'WORKER_ID_REQUIRED');
      const input = parseBody(workerStatusSchema, req.body);
      await manager.applyWorkerStatus(req.params.id, workerId, input as Record<string, unknown>);
      res.json({ ok: true });
    })
  );

  router.post(
    '/bots/:id/log',
    asyncHandler(async (req: WorkerAuthedRequest, res) => {
      const workerId = String(req.worker?.id || req.body?.workerId || '').trim();
      if (!workerId) throw badRequest('workerId wajib diisi', 'WORKER_ID_REQUIRED');
      const input = parseBody(workerLogSchema, req.body);
      await manager.applyWorkerLog(req.params.id, workerId, input);
      res.json({ ok: true });
    })
  );

  return router;
}

export function createWorkerAdminRoutes(): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      await store.markStaleWorkersOffline(env.workerHeartbeatTimeoutMs);
      const workers = await store.listWorkers();
      res.json({ workers: workers.map(workerView) });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const worker = await store.getWorker(req.params.id);
      if (!worker) throw notFound('Worker tidak ditemukan');
      const bots = await store.listBotsByWorker(worker.id);
      res.json({ worker: workerView(worker), bots: bots.map((b) => ({ id: b.id, name: b.name, status: b.status })) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const worker = await store.getWorker(req.params.id);
      if (!worker) throw notFound('Worker tidak ditemukan');
      const status = req.body?.status ? normalizeWorkerStatus(req.body.status) : undefined;
      const patch: Record<string, unknown> = {};
      if (status) patch.status = status;
      if (typeof req.body?.name === 'string') patch.name = req.body.name.trim().slice(0, 80);
      if (typeof req.body?.maxBots === 'number' && !worker.userId) {
        patch.max_bots = Math.max(1, Math.floor(req.body.maxBots));
      }
      if (typeof req.body?.host === 'string') patch.host = req.body.host.trim();
      const updated = await store.updateWorker(worker.id, patch);
      res.json({ worker: updated ? workerView(updated) : null });
    })
  );

  return router;
}