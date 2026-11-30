import express from 'express';
import { config } from './config';
import { registerWorker, sendHeartbeat } from './backend';
import { commandBot, getActiveCount, getBotStatus, getResourceUsage, restartBot, startBot, stopAllBots, stopBot } from './botRunner';

const app = express();
app.use(express.json({ limit: '256kb' }));

function requireWorkerSecret(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = String(req.headers.authorization || '');
  const bearer = /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, '').trim() : '';
  const secret = bearer || String(req.headers['x-worker-secret'] || '');
  if (!secret || secret !== config.workerSecret) {
    return res.status(401).json({ ok: false, error: 'Unauthorized worker request' });
  }
  next();
}

app.get('/health', (_req, res) => {
  const usage = getResourceUsage();
  res.json({
    ok: true,
    workerId: config.workerId,
    name: config.workerName,
    activeBots: getActiveCount(),
    maxBots: config.maxBots,
    ...usage
  });
});

app.use('/internal', requireWorkerSecret);

app.post('/internal/bots/start', async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.botId || !body.host || !body.port || !body.username) {
      return res.status(400).json({ ok: false, error: 'botId, host, port, username wajib diisi' });
    }
    const proxy = body.proxy && body.proxy.enabled ? {
      enabled: true,
      type: body.proxy.type === 'socks4' ? 'socks4' : 'socks5',
      host: String(body.proxy.host || ''),
      port: Number(body.proxy.port),
      username: body.proxy.username ? String(body.proxy.username) : null,
      password: body.proxy.password ? String(body.proxy.password) : null
    } as const : null;

    const result = await startBot({
      botId: String(body.botId),
      userId: String(body.userId || ''),
      name: String(body.name || body.botId),
      host: String(body.host),
      port: Number(body.port),
      edition: body.edition === 'bedrock' ? 'bedrock' as const : 'java' as const,
      minecraftVersion: body.minecraftVersion ?? null,
      authMode: body.authMode === 'microsoft' ? 'microsoft' : 'offline',
      username: String(body.username),
      password: body.password ?? null,
      controlToken: body.controlToken ? String(body.controlToken) : undefined,
      proxy
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: (error as Error).message });
  }
});

app.post('/internal/bots/:id/stop', async (req, res) => {
  try {
    const result = await stopBot(req.params.id, String(req.body?.reason || 'dimatikan'));
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: (error as Error).message });
  }
});

app.post('/internal/bots/:id/restart', async (req, res) => {
  try {
    const body = req.body || {};
    const proxy = body.proxy && body.proxy.enabled ? {
      enabled: true,
      type: body.proxy.type === 'socks4' ? 'socks4' : 'socks5',
      host: String(body.proxy.host || ''),
      port: Number(body.proxy.port),
      username: body.proxy.username ? String(body.proxy.username) : null,
      password: body.proxy.password ? String(body.proxy.password) : null
    } as const : body.proxy === null ? null : undefined;
    const updates = {
      ...(body.host ? { host: String(body.host) } : {}),
      ...(body.port ? { port: Number(body.port) } : {}),
      ...(body.edition !== undefined ? { edition: body.edition === 'bedrock' ? 'bedrock' as const : 'java' as const } : {}),
      ...(body.minecraftVersion !== undefined ? { minecraftVersion: body.minecraftVersion ?? null } : {}),
      ...(body.authMode ? { authMode: body.authMode === 'microsoft' ? 'microsoft' as const : 'offline' as const } : {}),
      ...(body.username ? { username: String(body.username) } : {}),
      ...(body.password !== undefined ? { password: body.password ?? null } : {}),
      ...(proxy !== undefined ? { proxy } : {})
    };
    const result = await restartBot(req.params.id, updates);
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: (error as Error).message });
  }
});

app.post('/internal/bots/:id/command', async (req, res) => {
  try {
    const line = String(req.body?.line || '').trim();
    if (!line) return res.status(400).json({ ok: false, error: 'line wajib diisi' });
    const result = await commandBot(req.params.id, line);
    res.json({ ok: true, result });
  } catch (error) {
    res.status(500).json({ ok: false, error: (error as Error).message });
  }
});

app.get('/internal/bots/:id/status', async (req, res) => {
  try {
    const result = await getBotStatus(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: (error as Error).message });
  }
});

let heartbeatTimer: NodeJS.Timeout | null = null;
let registered = false;

async function ensureRegistered(): Promise<boolean> {
  try {
    await registerWorker();
    if (!registered) console.log(`[worker] terdaftar ke backend: ${config.backendUrl} sebagai ${config.workerId}`);
    registered = true;
    return true;
  } catch (error) {
    registered = false;
    console.error('[worker] gagal register:', (error as Error).message);
    return false;
  }
}

async function registerAndHeartbeat() {
  await ensureRegistered();

  const tick = async () => {
    if (!registered) {
      const ok = await ensureRegistered();
      if (!ok) return;
    }
    const usage = getResourceUsage();
    try {
      await sendHeartbeat({
        status: 'ONLINE',
        cpuUsage: usage.cpuUsage,
        memoryUsage: usage.memoryUsage,
        activeBotCount: getActiveCount(),
        maxBotCount: config.maxBots,
        host: config.workerHost
      });
    } catch (error) {
      const message = (error as Error).message || '';
      console.error('[worker] heartbeat gagal:', message);
      if (/tidak ditemukan|unknown worker|401|403/i.test(message)) registered = false;
    }
  };

  await tick();
  heartbeatTimer = setInterval(() => void tick(), config.heartbeatMs);
  heartbeatTimer.unref?.();
}

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} diterima, shutdown...`);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  try {
    await sendHeartbeat({ status: 'OFFLINE', activeBotCount: 0 });
  } catch {}
  await stopAllBots();
  process.exit(0);
}

app.listen(config.port, async () => {
  console.log(`[worker] ${config.workerName} listening on :${config.port}`);
  console.log(`[worker] backend: ${config.backendUrl}`);
  await registerAndHeartbeat();
});

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));