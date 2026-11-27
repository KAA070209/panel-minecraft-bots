import bcrypt from 'bcryptjs';
import { Router } from 'express';
import type { BotManager } from '../bots/BotManager';
import { store } from '../db/store';
import { clearAuthCookie, requireAuth, setAuthCookie, signToken } from '../lib/auth';
import { asyncHandler, badRequest, notFound, unauthorized } from '../lib/errors';
import { parseBody } from '../lib/http';
import { publicUser } from '../lib/views';
import { loginSchema, passwordSchema, profileSchema, registerSchema } from '../lib/validation';
import type { AuthedRequest } from '../types';

export function createAuthRoutes(manager: BotManager): Router {
  const router = Router();

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const input = parseBody(registerSchema, req.body);
      const user = await store.createUser({
        name: input.name,
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, 10)
      });
      const token = signToken(user.id, user.role);
      setAuthCookie(res, token);
      await store.addSystemLog('INFO', `User baru mendaftar: ${user.email}`, { userId: user.id });
      res.status(201).json({ user: publicUser(user), token });
    })
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const input = parseBody(loginSchema, req.body);
      const user = await store.findUserByEmail(input.email);
      if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
        throw unauthorized('Email atau password salah', 'INVALID_CREDENTIALS');
      }
      if (!user.active) throw badRequest('Akun dinonaktifkan', 'ACCOUNT_DISABLED');
      const token = signToken(user.id, user.role);
      setAuthCookie(res, token);
      res.json({ user: publicUser(user), token });
    })
  );

  router.post('/logout', (_req, res) => {
    clearAuthCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  router.patch(
    '/profile',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(profileSchema, req.body);
      const user = await store.updateUser(req.user!.id, input as Record<string, unknown>);
      if (!user) throw notFound('User tidak ditemukan');
      res.json({ user: publicUser(user) });
    })
  );

  router.post(
    '/password',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(passwordSchema, req.body);
      const current = await store.findUserById(req.user!.id);
      if (!current || !(await bcrypt.compare(input.currentPassword, current.passwordHash))) {
        throw badRequest('Password lama salah', 'INVALID_PASSWORD');
      }
      await store.updateUser(current.id, { password_hash: await bcrypt.hash(input.newPassword, 10) });
      res.json({ ok: true });
    })
  );

  router.delete(
    '/account',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      for (const bot of await store.listBots(userId)) {
        try {
          await manager.stop(bot.id, 'akun dihapus');
        } catch {
          // bot mungkin sudah mati; tetap lanjut penghapusan
        }
      }
      await store.deleteUser(userId);
      clearAuthCookie(res);
      res.json({ ok: true });
    })
  );

  return router;
}
