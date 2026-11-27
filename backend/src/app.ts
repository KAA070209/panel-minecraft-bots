import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { BotManager } from './bots/BotManager';
import { env } from './config/env';
import { errorMiddleware } from './lib/errors';
import { createAdminRoutes } from './modules/admin.routes';
import { createAuthRoutes } from './modules/auth.routes';
import { createBotRoutes, createStatsRoutes } from './modules/bots.routes';
import { createServerRoutes } from './modules/servers.routes';

export function createApp(manager: BotManager): express.Express {
  const app = express();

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
  app.use(express.json({ limit: '256kb' }));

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
  app.use('/api/auth/register', authLimiter);

  app.use('/api/auth', createAuthRoutes(manager));
  app.use('/api/servers', createServerRoutes());
  app.use('/api/bots', createBotRoutes(manager));
  app.use('/api/stats', createStatsRoutes());
  app.use('/api/admin', createAdminRoutes(manager));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan', code: 'NOT_FOUND' });
  });

  app.use(errorMiddleware);
  return app;
}
