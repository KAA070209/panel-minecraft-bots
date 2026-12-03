import crypto from 'node:crypto';
import { env } from '../config/env';
import { store } from '../db/store';
import { badRequest, conflict, notFound } from '../lib/errors';
import { decryptSecret } from '../lib/crypto';
import { botView } from '../lib/views';
import type { BotRecord, BotStatus, BotStatusDetail, WorkerRecord } from '../types';
import { scheduler } from '../modules/scheduler/scheduler';
import {
  workerCommand,
  workerRestartBot,
  workerStartBot,
  workerStopBot,
  workerBotStatus
} from './workerClient';

type Emit = (userId: string, event: string, payload: unknown) => void;

function sanitizeUsername(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16);
  if (base.length >= 3) return base;
  return `${base || 'bot'}${'bot'.slice(0, 3 - base.length)}`;
}

function normalizeStatus(value: unknown, fallback: BotStatus = 'STARTING'): BotStatus {
  const raw = String(value || '').toUpperCase();
  const allowed: BotStatus[] = [
    'CREATED',
    'QUEUED',
    'STARTING',
    'ONLINE',
    'STOPPING',
    'STOPPED',
    'RESTARTING',
    'DISCONNECTED',
    'RECOVERING',
    'ERROR'
  ];
  return (allowed as string[]).includes(raw) ? (raw as BotStatus) : fallback;
}

export class BotManager {
  private emit: Emit;
  private watchdogTimer: NodeJS.Timeout | null = null;

  constructor(emit: Emit) {
    this.emit = emit;
  }

  async init(): Promise<void> {
    if (env.restoreBotsOnBoot) {
      const bots = (await store.listBots()).filter((bot) =>
        ['QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status)
      );
      for (const bot of bots) {
        await store.updateBot(bot.id, {
          status: 'STOPPED',
          pid: null,
          control_port: null,
          control_token: null,
          container_id: null,
          started_at: null
        });
        await this.addLog(bot.id, 'WARN', 'Backend restart terdeteksi; bot ditandai STOPPED dan perlu dijalankan ulang.');
        this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'STOPPED' });
      }
    }

    // Jalankan setelah restore supaya bot yang baru di-reset ke STOPPED tidak
    // ikut ditandai ERROR saat backend sempat start sebelum worker reconnect.
    await store.markStaleWorkersOffline(env.workerHeartbeatTimeoutMs);
    const staleWorkers = await store.listWorkers();
    for (const worker of staleWorkers) {
      if (worker.status === 'OFFLINE') await this.handleWorkerOffline(worker.id);
      else await this.handleWorkerOnline(worker.id);
    }

    this.watchdogTimer = setInterval(() => {
      void this.watchdog().catch((error) => console.error('[bot-manager] watchdog error:', error));
    }, Math.max(5000, Math.floor(env.workerHeartbeatTimeoutMs / 2)));
    this.watchdogTimer.unref?.();
  }

  async start(botId: string, actorUserId?: string, isRestore = false): Promise<ReturnType<typeof botView>> {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId && !isRestore) throw notFound('Bot tidak ditemukan');
    if (bot.authMode === 'microsoft' && bot.edition !== 'bedrock') {
      throw badRequest(
        'Autentikasi Microsoft belum didukung worker saat ini untuk Java. Gunakan mode Offline.',
        'MICROSOFT_UNSUPPORTED'
      );
    }
    if (['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'QUEUED'].includes(bot.status)) {
      throw conflict('Bot sudah berjalan atau sedang diproses', 'BOT_ALREADY_RUNNING');
    }

    const owner = await store.findUserById(bot.userId);
    if (!owner) throw notFound('Owner bot tidak ditemukan');
    if (!owner.active) throw badRequest('Akun owner dinonaktifkan', 'OWNER_DISABLED');
    if (!owner.planSelected) throw badRequest('Pilih paket terlebih dahulu sebelum menjalankan bot.', 'PLAN_REQUIRED');
    const runningCount = await store.countRunningBots(bot.userId);
    if (runningCount >= owner.botLimit) {
      throw conflict(
        `Batas bot aktif tercapai (${owner.botLimit}). Matikan bot lain atau upgrade paket.`,
        'BOT_LIMIT_REACHED'
      );
    }

    await store.updateBot(bot.id, { status: 'QUEUED', status_detail: JSON.stringify({ queue: 'scheduler' }) });
    this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'QUEUED' });

    const decision = await scheduler.selectWorker(bot);
    if (!decision) {
      await store.updateBot(bot.id, { status: 'ERROR', status_detail: JSON.stringify({ error: 'Tidak ada worker tersedia' }) });
      await this.addLog(bot.id, 'ERROR', 'Tidak ada worker tersedia untuk menjalankan bot.');
      this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'ERROR' });
      throw conflict('Tidak ada worker tersedia. Coba lagi nanti.', 'NO_WORKER_AVAILABLE');
    }

    const worker = decision.worker;
    const controlToken = crypto.randomBytes(24).toString('hex');
    const password = decryptSecret(bot.passwordCipher);
    const proxy =
      owner.proxyEnabled && owner.proxyHost && owner.proxyPort
        ? {
            enabled: true,
            type: owner.proxyType,
            host: owner.proxyHost,
            port: owner.proxyPort,
            username: owner.proxyUsername || null,
            password: decryptSecret(owner.proxyPasswordCipher)
          }
        : null;
    const payload = {
      botId: bot.id,
      userId: bot.userId,
      name: bot.name,
      host: bot.host,
      port: bot.port,
      edition: bot.edition,
      minecraftVersion: bot.minecraftVersion || null,
      authMode: bot.authMode,
      username: bot.username || sanitizeUsername(bot.name),
      password,
      controlToken,
      proxy
    };

    await store.updateBot(bot.id, {
      status: 'STARTING',
      worker_id: worker.id,
      control_token: controlToken,
      container_id: null,
      started_at: new Date().toISOString(),
      status_detail: JSON.stringify({ workerId: worker.id, workerName: worker.name })
    });
    await scheduler.refreshWorkerLoad(worker.id);
    await this.addLog(bot.id, 'INFO', `Bot dijadwalkan ke worker ${worker.name} (${worker.id}).`);
    this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'STARTING', workerId: worker.id });

    try {
      const response = await workerStartBot(worker, payload);
      const detail = (response.detail as BotStatusDetail | undefined) || { workerId: worker.id, workerName: worker.name };
      const status = normalizeStatus(response.status, 'STARTING');
      await store.updateBot(bot.id, {
        status,
        container_id: response.containerId ? String(response.containerId) : null,
        status_detail: JSON.stringify(detail)
      });
      await this.addLog(bot.id, 'INFO', `Worker ${worker.name} menerima perintah start.`);
      this.emit(bot.userId, 'bot:status', { botId: bot.id, status, detail, workerId: worker.id });
    } catch (error) {
      await store.updateBot(bot.id, {
        status: 'ERROR',
        status_detail: JSON.stringify({ error: (error as Error).message, workerId: worker.id })
      });
      await scheduler.refreshWorkerLoad(worker.id);
      await this.addLog(bot.id, 'ERROR', `Gagal start di worker ${worker.name}: ${(error as Error).message}`);
      this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'ERROR' });
      throw error;
    }

    return await this.view(bot.id);
  }

  async stop(botId: string, reason = 'dimatikan dari panel'): Promise<ReturnType<typeof botView>> {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');

    await store.updateBot(botId, { status: 'STOPPING' });
    this.emit(bot.userId, 'bot:status', { botId, status: 'STOPPING' });

    const worker = bot.workerId ? await store.getWorker(bot.workerId) : null;
    if (!worker) {
      await this.finalizeStop(bot, reason);
      return await this.view(botId);
    }

    try {
      await workerStopBot(worker, botId, reason);
      await this.addLog(botId, 'INFO', `Perintah stop dikirim ke worker ${worker.name}.`);
    } catch (error) {
      await this.addLog(botId, 'WARN', `Gagal mengirim stop ke worker ${worker.name}: ${(error as Error).message}`);
      await this.finalizeStop(bot, reason);
    }

    return await this.view(botId);
  }

  async restart(botId: string, actorUserId?: string): Promise<ReturnType<typeof botView>> {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId) throw notFound('Bot tidak ditemukan');

    await store.updateBot(botId, { status: 'RESTARTING' });
    this.emit(bot.userId, 'bot:status', { botId, status: 'RESTARTING' });

    const worker = bot.workerId ? await store.getWorker(bot.workerId) : null;
    if (worker && ['ONLINE', 'BUSY', 'DRAINING'].includes(worker.status)) {
      try {
        const owner = await store.findUserById(bot.userId);
        const proxy =
          owner?.proxyEnabled && owner.proxyHost && owner.proxyPort
            ? {
                enabled: true,
                type: owner.proxyType,
                host: owner.proxyHost,
                port: owner.proxyPort,
                username: owner.proxyUsername || null,
                password: decryptSecret(owner.proxyPasswordCipher)
              }
            : null;
        await workerRestartBot(worker, botId, {
          host: bot.host,
          port: bot.port,
          edition: bot.edition,
          minecraftVersion: bot.minecraftVersion || null,
          authMode: bot.authMode,
          username: bot.username || sanitizeUsername(bot.name),
          password: decryptSecret(bot.passwordCipher),
          proxy
        });
        await this.addLog(botId, 'INFO', `Perintah restart dikirim ke worker ${worker.name}.`);
        return await this.view(botId);
      } catch (error) {
        await this.addLog(botId, 'WARN', `Restart via worker gagal, fallback start ulang: ${(error as Error).message}`);
      }
    }

    await this.finalizeStop(bot, 'restart dari panel');
    return this.start(botId, bot.userId, true);
  }

  async command(botId: string, line: string, actorUserId?: string) {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId) throw notFound('Bot tidak ditemukan');
    const worker = bot.workerId ? await store.getWorker(bot.workerId) : null;
    if (!worker) throw badRequest('Bot tidak memiliki worker aktif', 'WORKER_NOT_ASSIGNED');
    if (!['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status)) {
      throw badRequest('Bot tidak sedang berjalan', 'BOT_NOT_RUNNING');
    }
    let result;
    try {
      result = await workerCommand(worker, botId, line);
    } catch (error) {
      const message = (error as Error).message || '';
      if (/bot tidak sedang berjalan/i.test(message)) {
        await this.finalizeStop(bot, 'worker melaporkan bot tidak berjalan');
        throw badRequest('Bot tidak sedang berjalan', 'BOT_NOT_RUNNING');
      }
      throw error;
    }
    await this.addLog(botId, 'INFO', `perintah: ${line}`);
    this.emit(bot.userId, 'bot:command', { botId, line, result });
    return result;
  }

  async commandAll(line: string, userId?: string) {
    const bots = await store.listBots(userId);
    const commandable: BotStatus[] = ['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'];
    const workerCache = new Map<string, WorkerRecord | null>();
    const resultMap = new Map<string, Record<string, unknown>>();
    const pending: BotRecord[] = [];

    for (const bot of bots) {
      const base = { botId: bot.id, botName: bot.name, ownerId: bot.userId, status: bot.status };

      if (!commandable.includes(bot.status)) {
        resultMap.set(bot.id, { ...base, skipped: true, reason: `Bot status ${bot.status}` });
        continue;
      }

      let worker: WorkerRecord | null = null;
      if (bot.workerId) {
        if (!workerCache.has(bot.workerId)) {
          workerCache.set(bot.workerId, await store.getWorker(bot.workerId));
        }
        worker = workerCache.get(bot.workerId) ?? null;
      }

      if (!worker) {
        resultMap.set(bot.id, { ...base, skipped: true, reason: 'Bot belum memiliki worker aktif' });
        continue;
      }
      if (worker.status === 'OFFLINE' || worker.status === 'ERROR') {
        resultMap.set(bot.id, { ...base, skipped: true, reason: `Worker ${worker.name} offline` });
        continue;
      }

      pending.push(bot);
    }

    // Kirim per bot secara terbatas (bukan sekaligus) supaya worker tidak
    // kebanjiran request dan heartbeat-nya tetap jalan.
    const concurrency = 2;
    let nextIndex = 0;
    const runWorker = async () => {
      while (nextIndex < pending.length) {
        const bot = pending[nextIndex++];
        const base = { botId: bot.id, botName: bot.name, ownerId: bot.userId, status: bot.status };
        try {
          const result = await this.command(bot.id, line, userId);
          resultMap.set(bot.id, { ...base, ok: true, result });
        } catch (error) {
          resultMap.set(bot.id, { ...base, ok: false, error: (error as Error).message });
        }
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(concurrency, pending.length) }, () => runWorker())
    );

    const results = bots.map((bot) => resultMap.get(bot.id)!);
    const summary = {
      total: bots.length,
      sent: results.filter((r) => r.ok === true).length,
      failed: results.filter((r) => r.ok === false).length,
      skipped: results.filter((r) => r.skipped === true).length
    };

    await this.addSystem('INFO', `Broadcast command ke ${summary.sent}/${summary.total} bot: ${line}`, {
      line,
      summary
    });

    return { ok: summary.failed === 0, line, summary, results };
  }

  async status(botId: string, actorUserId?: string) {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId) throw notFound('Bot tidak ditemukan');

    const worker = bot.workerId ? await store.getWorker(bot.workerId) : null;
    if (worker && ['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED', 'STOPPING'].includes(bot.status)) {
      try {
        const response = await workerBotStatus(worker, botId);
        await this.applyWorkerStatus(bot.id, worker.id, response);
      } catch {
        // status worker bisa sementara tidak tersedia; view DB tetap dikembalikan
      }
    }
    return this.view(botId);
  }

  async view(botId: string) {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    const server = bot.serverId ? await store.getServer(bot.userId, bot.serverId) : null;
    const worker = bot.workerId ? await store.getWorker(bot.workerId) : null;
    return botView(bot, { serverName: server?.name ?? null, workerName: worker?.name ?? null });
  }

  async stopAll(): Promise<void> {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.watchdogTimer = null;
    const bots = await store.listBots();
    for (const bot of bots) {
      if (!['QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED', 'STOPPING'].includes(bot.status)) continue;
      try {
        await this.stop(bot.id, 'backend shutdown');
      } catch (error) {
        console.error(`[bot-manager] gagal menghentikan ${bot.id}:`, error);
      }
    }
  }

  async applyWorkerStatus(botId: string, workerId: string, payload: Record<string, unknown>): Promise<void> {
    const bot = await store.getBot(botId);
    if (!bot) return;
    if (bot.workerId && bot.workerId !== workerId && !['STOPPED', 'ERROR'].includes(bot.status)) {
      return;
    }
    const status = normalizeStatus(payload.status, bot.status);
    const detail = (payload.detail as BotStatusDetail | undefined) || bot.statusDetail || {};
    const patch: Record<string, unknown> = {
      status,
      status_detail: JSON.stringify({ ...detail, workerId }),
      worker_id: workerId
    };
    if (payload.containerId !== undefined) patch.container_id = payload.containerId ? String(payload.containerId) : null;
    if (status === 'ONLINE' || status === 'STARTING' || status === 'RECOVERING') {
      if (!bot.startedAt) patch.started_at = new Date().toISOString();
    }
    if (status === 'STOPPED' || status === 'ERROR') {
      const started = bot.startedAt ? new Date(bot.startedAt).getTime() : Date.now();
      patch.total_uptime_ms = bot.totalUptimeMs + Math.max(0, Date.now() - started);
      patch.started_at = null;
      patch.control_port = null;
      patch.control_token = null;
      patch.pid = null;
      if (status === 'STOPPED') patch.container_id = null;
    }
    await store.updateBot(botId, patch);
    await scheduler.refreshWorkerLoad(workerId);
    this.emit(bot.userId, 'bot:status', { botId, status, detail, workerId });
  }

  async applyWorkerLog(
    botId: string,
    workerId: string,
    log: { level?: string; message?: string; createdAt?: string }
  ): Promise<void> {
    const bot = await store.getBot(botId);
    if (!bot) return;
    if (bot.workerId && bot.workerId !== workerId) return;
    const level = String(log.level || 'INFO').toUpperCase();
    const message = String(log.message || '').trim();
    if (!message) return;
    const record = await store.addBotLog(botId, level, message);
    this.emit(bot.userId, 'bot:log', { botId, log: record });
  }

  async handleWorkerOffline(workerId: string): Promise<void> {
    const worker = await store.getWorker(workerId);
    if (!worker) return;
    await store.updateWorker(workerId, { status: 'OFFLINE', active_bots: 0 });
    const bots = await store.listBotsByWorker(workerId);
    for (const bot of bots) {
      if (!['QUEUED', 'STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED', 'STOPPING'].includes(bot.status)) {
        continue;
      }
      await store.updateBot(bot.id, {
        status: 'ERROR',
        status_detail: JSON.stringify({ ...(bot.statusDetail || {}), error: 'Worker offline', workerId }),
        started_at: null,
        control_port: null,
        control_token: null,
        pid: null
      });
      await this.addLog(bot.id, 'ERROR', `Worker ${worker.name} offline; bot ditandai ERROR.`);
      this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'ERROR', workerId });
    }
  }

  async handleWorkerOnline(workerId: string): Promise<void> {
    const worker = await store.getWorker(workerId);
    if (!worker) return;
    const bots = await store.listBotsByWorker(workerId);
    for (const bot of bots) {
      if (bot.status !== 'ERROR' || bot.statusDetail?.error !== 'Worker offline') continue;
      await store.updateBot(bot.id, {
        status: 'STOPPED',
        status_detail: JSON.stringify({ ...(bot.statusDetail || {}), error: null, lastReason: 'Worker kembali online' }),
        started_at: null,
        pid: null,
        control_port: null,
        control_token: null
      });
      await this.addLog(bot.id, 'INFO', `Worker ${worker.name} kembali online; bot siap dijalankan ulang.`);
      this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'STOPPED', workerId });
    }
  }

  private async watchdog(): Promise<void> {
    const stale = await store.markStaleWorkersOffline(env.workerHeartbeatTimeoutMs);
    for (const worker of stale) {
      await this.addSystem('WARN', `Worker heartbeat timeout: ${worker.name}`, { workerId: worker.id });
      await this.handleWorkerOffline(worker.id);
    }
  }

  private async finalizeStop(bot: BotRecord, reason: string): Promise<void> {
    const now = Date.now();
    const started = bot.startedAt ? new Date(bot.startedAt).getTime() : now;
    await store.updateBot(bot.id, {
      status: 'STOPPED',
      status_detail: JSON.stringify({ ...(bot.statusDetail || {}), lastReason: reason }),
      pid: null,
      control_port: null,
      control_token: null,
      container_id: null,
      started_at: null,
      total_uptime_ms: bot.totalUptimeMs + Math.max(0, now - started)
    });
    await scheduler.releaseWorker(bot.workerId);
    await this.addLog(bot.id, 'INFO', `Bot berhenti: ${reason}`);
    this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'STOPPED' });
  }

  private async addLog(botId: string, level: string, message: string) {
    return store.addBotLog(botId, level, message);
  }

  private async addSystem(level: string, message: string, meta: Record<string, unknown> = {}) {
    return store.addSystemLog(level, message, meta);
  }
}

export { sanitizeUsername };