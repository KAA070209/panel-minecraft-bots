import { Router } from 'express';
import { store } from '../db/store';
import { requireAuth } from '../lib/auth';
import { asyncHandler, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { publicServer } from '../lib/views';
import { serverSchema } from '../lib/validation';
import type { AuthedRequest } from '../types';

export function createServerRoutes(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const servers = await store.listServers(req.user!.id);
      res.json({ servers: servers.map(publicServer) });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(serverSchema, req.body);
      const server = await store.createServer({ ...input, userId: req.user!.id });
      res.status(201).json({ server: publicServer(server) });
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(serverSchema.partial(), req.body);
      // store.buildUpdate memakai nama kolom snake_case, bukan field camelCase dari Zod.
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.host !== undefined) patch.host = input.host;
      if (input.port !== undefined) patch.port = input.port;
      if (input.edition !== undefined) patch.edition = input.edition;
      if (input.minecraftVersion !== undefined) patch.minecraft_version = input.minecraftVersion;
      const server = await store.updateServer(req.user!.id, req.params.id, patch);
      if (!server) throw notFound('Server tidak ditemukan');
      res.json({ server: publicServer(server) });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req: AuthedRequest, res) => {
      const removed = await store.deleteServer(req.user!.id, req.params.id);
      if (!removed) throw notFound('Server tidak ditemukan');
      res.json({ ok: true });
    })
  );

  return router;
}
