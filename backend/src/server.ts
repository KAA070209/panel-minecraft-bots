import http from 'node:http';
import { createApp } from './app';
import { BotManager } from './bots/BotManager';
import { env } from './config/env';
import { store } from './db/store';
import { botLogCleanup } from './lib/logCleanup';
import { realtime } from './realtime/ws';

async function main(): Promise<void> {
  await store.init();
  const manager = new BotManager((userId, event, payload) => realtime.broadcast(userId, event, payload));
  const app = createApp(manager);
  const server = http.createServer(app);
  realtime.attach(server);

  await manager.init();
  await store.addSystemLog('INFO', 'Backend MineBotPanel siap', { port: env.port });

  void botLogCleanup.run().catch((error) => console.error('[log-cleanup] gagal saat pembersihan awal:', error));
  botLogCleanup.start();

  server.listen(env.port, () => {
    console.log(`[api] MineBotPanel API berjalan di http://localhost:${env.port}`);
    console.log(`[api] database: ${env.isPostgres ? 'PostgreSQL' : 'SQLite'}`);
    console.log(`[api] worker: ${env.botWorkerDir}`);
  });

  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[api] ${signal} diterima, menghentikan bot...`);
    botLogCleanup.stop();
    await manager.stopAll();
    realtime.close();
    server.close(() => {
      void store.close().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('[api] gagal start:', error);
  process.exit(1);
});
