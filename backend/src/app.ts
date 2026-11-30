import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Request } from 'express';
import type { BotManager } from './bots/BotManager';
import { env } from './config/env';
import { errorMiddleware } from './lib/errors';
import { createAdminRoutes } from './modules/admin.routes';
import { createAuthRoutes } from './modules/auth.routes';
import { createBotRoutes, createStatsRoutes } from './modules/bots.routes';
import { createPaymentRoutes } from './modules/payments.routes';
import { createPlanRoutes } from './modules/plans.routes';
import { createServerRoutes } from './modules/servers.routes';
import { createWorkerAdminRoutes, createWorkerInternalRoutes } from './modules/workers.routes';

export function createApp(manager: BotManager): express.Express {
  const app = express();

  // Reverse proxy (Nginx/Cloudflare/load balancer) mengirim X-Forwarded-For.
  // Tanpa ini express-rate-limit tidak bisa mengenali IP client dengan benar.
  app.set('trust proxy', env.trustProxy);

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: false
    })
  );
  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((origin) => origin.trim()),
      credentials: true
    })
  );
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      }
    }),
    // Duitku mengirim callback sebagai application/x-www-form-urlencoded.
    express.urlencoded({ extended: false, limit: '256kb' })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'minebotpanel-api', time: new Date().toISOString() });
  });

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Terlalu banyak percobaan login, coba lagi nanti.' }
  });
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/discord', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/verify-email', authLimiter);
  app.use('/api/auth/resend-verification', authLimiter);
  app.use('/api/auth/forgot-password', authLimiter);
  app.use('/api/auth/verify-password-reset-otp', authLimiter);
  app.use('/api/auth/reset-password', authLimiter);

  // Halaman login melakukan polling status persetujuan beberapa detik sekali.
  const approvalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 90,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Terlalu banyak permintaan persetujuan, coba lagi nanti.' }
  });
  app.use('/api/auth/login-approval', approvalLimiter);
  app.use('/api/auth/login-approvals', approvalLimiter);

  app.use('/api/auth', createAuthRoutes(manager));
  app.use('/api/plans', createPlanRoutes());
  app.use('/api/payments', createPaymentRoutes());
  app.use('/api/servers', createServerRoutes());
  app.use('/api/bots', createBotRoutes(manager));
  app.use('/api/stats', createStatsRoutes());
  app.use('/api/workers', createWorkerInternalRoutes(manager));
  app.use('/api/admin/workers', createWorkerAdminRoutes());
  app.use('/api/admin', createAdminRoutes(manager));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan', code: 'NOT_FOUND' });
  });

  app.use(errorMiddleware);
  return app;
}
