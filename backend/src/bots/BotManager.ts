import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { env } from '../config/env';
import { store } from '../db/store';
import { badRequest, conflict, notFound } from '../lib/errors';
import { decryptSecret } from '../lib/crypto';
import { botView } from '../lib/views';
import type { BotRecord, BotStatus, BotStatusDetail } from '../types';
import { controlRequest, parseStatusLines, parseUptime } from './workerClient';

type Emit = (userId: string, event: string, payload: unknown) => void;

interface RunningBot {
  botId: string;
  userId: string;
  child: ChildProcessByStdio<null, Readable, Readable>;
  port: number;
  token: string;
  startedAt: number;
  buffer: string;
  pollTimer: NodeJS.Timeout | null;
  detail: BotStatusDetail;
}

const ANSI = /\u001b\[[0-9;]*m/g;

function sanitizeUsername(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16);
  if (base.length >= 3) return base;
  return `${base || 'bot'}${'bot'.slice(0, 3 - base.length)}`;
}

function statusFromWorker(raw: string, startedAt: number): BotStatus {
  switch (String(raw || '').toLowerCase()) {
    case 'online':
    case 'authenticated':
      return raw.toLowerCase() === 'online' ? 'ONLINE' : 'STARTING';
    case 'connecting':
    case 'reconnecting':
    case 'idle':
      return 'STARTING';
    case 'stopping':
      return 'STOPPING';
    case 'stopped':
      return 'STOPPED';
    case 'auth-failed':
    case 'fatal':
    case 'offline':
      return Date.now() - startedAt < 15000 ? 'STARTING' : 'ERROR';
    default:
      return 'STARTING';
  }
}

function findFreePort(start: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : start;
      server.close(() => resolve(port));
    });
  });
}

export class BotManager {
  private running = new Map<string, RunningBot>();
  private emit: Emit;

  constructor(emit: Emit) {
    this.emit = emit;
  }

  async init(): Promise<void> {
    fs.mkdirSync(env.botRuntimeDir, { recursive: true });
    if (!env.restoreBotsOnBoot) return;
    const candidates = (await store.listBots()).filter((bot) =>
      ['STARTING', 'ONLINE', 'RESTARTING'].includes(bot.status)
    );
    for (const bot of candidates) {
      await store.updateBot(bot.id, {
        status: 'STOPPED',
        pid: null,
        control_token: null,
        control_port: null,
        started_at: null
      });
      await this.addLog(bot.id, 'WARN', 'Backend restart terdeteksi; bot lama dimatikan dan dinyalakan ulang.');
    }
    for (const bot of candidates) {
      try {
        await this.start(bot.id, bot.userId, true);
      } catch (error) {
        await this.addLog(bot.id, 'ERROR', `Gagal memulihkan bot: ${(error as Error).message}`);
      }
    }
  }

  async start(botId: string, actorUserId?: string, isRestore = false): Promise<ReturnType<typeof botView>> {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId && !isRestore) throw notFound('Bot tidak ditemukan');
    if (bot.authMode === 'microsoft') {
      throw badRequest(
        'Autentikasi Microsoft belum didukung mc-afk-bot. Gunakan mode Offline.',
        'MICROSOFT_UNSUPPORTED'
      );
    }
    if (this.running.has(bot.id) && this.isAlive(bot.id)) {
      throw conflict('Bot sudah berjalan', 'BOT_ALREADY_RUNNING');
    }
    const owner = await store.findUserById(bot.userId);
    if (!owner) throw notFound('Owner bot tidak ditemukan');
    if (!owner.active) throw badRequest('Akun owner dinonaktifkan', 'OWNER_DISABLED');
    const runningCount = await store.countRunningBots(bot.userId);
    if (runningCount >= owner.botLimit) {
      throw conflict(
        `Batas bot aktif tercapai (${owner.botLimit}). Matikan bot lain atau upgrade paket.`,
        'BOT_LIMIT_REACHED'
      );
    }

    const token = crypto.randomBytes(24).toString('hex');
    const port = await findFreePort(env.botControlPortStart);
    const configPath = path.join(env.botRuntimeDir, `${bot.id}.json`);
    const password = decryptSecret(bot.passwordCipher);
    const config = {
      server: { host: bot.host, port: bot.port },
      account: { username: bot.username || sanitizeUsername(bot.name) },
      version: bot.minecraftVersion || null,
      register: {
        enabled: true,
        mode: password ? 'login' : 'auto',
        password,
        delayMs: 1500,
        retryMs: 6000,
        maxAttempts: 3,
        maxAuthFailures: 3
      },
      startup: { stopAll: true },
      afk: { mode: 'safe' },
      survival: { autoEat: true, rescue: true },
      join: { spawnTimeoutMs: 90000, autoJoin: true, autoReconnect: true },
      reconnect: { baseMs: 6000, maxMs: 180000, factor: 1.8, jitter: 0.3, maxAttempts: 0 },
      logging: { level: 'info', file: null, color: false, logChat: true },
      api: { enabled: true, host: '127.0.0.1', port, token, logRequests: false }
    };
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(configPath, 0o600);

    const entry = path.resolve(env.botWorkerDir, env.botWorkerEntry);
    if (!fs.existsSync(entry)) {
      throw badRequest(`Worker mc-afk-bot tidak ditemukan: ${entry}`, 'WORKER_MISSING');
    }

    const child = spawn(process.execPath, [entry], {
      cwd: env.botWorkerDir,
      env: {
        ...process.env,
        MC_CONFIG: configPath,
        MC_NO_ENV_FILE: '1',
        MC_MODE: 'single',
        MC_API: '1',
        MC_API_HOST: '127.0.0.1',
        MC_API_PORT: String(port),
        MC_API_TOKEN: token
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    const state: RunningBot = {
      botId: bot.id,
      userId: bot.userId,
      child,
      port,
      token,
      startedAt: Date.now(),
      buffer: '',
      pollTimer: null,
      detail: {}
    };
    this.running.set(bot.id, state);

    const handleOutput = (chunk: Buffer, stream: 'stdout' | 'stderr') => {
      state.buffer += chunk.toString('utf8');
      const lines = state.buffer.split(/\r?\n/);
      state.buffer = lines.pop() || '';
      for (const line of lines) {
        if (line.trim()) void this.handleLine(state, line, stream === 'stderr' ? 'ERROR' : undefined);
      }
    };
    child.stdout.on('data', (chunk: Buffer) => handleOutput(chunk, 'stdout'));
    child.stderr.on('data', (chunk: Buffer) => handleOutput(chunk, 'stderr'));
    child.on('error', (error) => {
      void this.addLog(bot.id, 'ERROR', `Worker gagal dijalankan: ${error.message}`);
    });
    child.on('exit', (code, signal) => {
      void this.handleExit(state, code, signal);
    });

    const now = new Date().toISOString();
    await store.updateBot(bot.id, {
      status: 'STARTING',
      status_detail: JSON.stringify({}),
      pid: child.pid ?? null,
      control_port: port,
      control_token: token,
      started_at: now
    });
    await this.addLog(bot.id, 'INFO', `Menjalankan mc-afk-bot ${bot.username}@${bot.host}:${bot.port} (API port ${port}).`);
    await store.addSystemLog('INFO', `Bot ${bot.name} dimulai`, { botId: bot.id, userId: bot.userId });

    await this.poll(state);
    state.pollTimer = setInterval(() => void this.poll(state), 4000);
    state.pollTimer.unref?.();

    this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'STARTING' });
    return await this.view(bot.id);
  }

  async stop(botId: string, reason = 'dimatikan dari panel'): Promise<ReturnType<typeof botView>> {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    const state = this.running.get(botId);
    await store.updateBot(botId, { status: 'STOPPING' });
    this.emit(bot.userId, 'bot:status', { botId, status: 'STOPPING' });

    if (!state || !this.isAlive(botId)) {
      await this.finalizeStop(bot, state, reason);
      return await this.view(botId);
    }

    try {
      await controlRequest(state.port, state.token, '/api/command', 'POST', { line: 'shutdown' });
    } catch {
      state.child.kill('SIGTERM');
    }

    await Promise.race([
      new Promise<void>((resolve) => state.child.once('exit', () => resolve())),
      new Promise<void>((resolve) => setTimeout(resolve, 3000))
    ]);
    if (this.isAlive(botId)) {
      state.child.kill('SIGKILL');
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
    }
    // handleExit sudah memfinalisasi kalau child benar-benar keluar.
    if (this.running.has(botId)) await this.finalizeStop(bot, state, reason);
    return await this.view(botId);
  }

  async restart(botId: string, actorUserId?: string): Promise<ReturnType<typeof botView>> {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId) throw notFound('Bot tidak ditemukan');
    const userId = bot.userId;
    await this.stop(botId, 'restart dari panel');
    await store.updateBot(botId, { status: 'RESTARTING' });
    this.emit(userId, 'bot:status', { botId, status: 'RESTARTING' });
    return this.start(botId, userId, true);
  }

  async command(botId: string, line: string, actorUserId?: string) {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId) throw notFound('Bot tidak ditemukan');
    const state = this.running.get(botId);
    if (!state || !this.isAlive(botId)) throw badRequest('Bot tidak sedang berjalan', 'BOT_NOT_RUNNING');
    const result = await controlRequest(state.port, state.token, '/api/command', 'POST', { line });
    await this.addLog(botId, 'INFO', `perintah: ${line}`);
    for (const item of result.results || []) {
      for (const message of item.lines || []) await this.addLog(botId, 'INFO', message);
    }
    this.emit(bot.userId, 'bot:command', { botId, line, result });
    return result;
  }

  async status(botId: string, actorUserId?: string) {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    if (actorUserId && bot.userId !== actorUserId) throw notFound('Bot tidak ditemukan');
    const state = this.running.get(botId);
    if (state && this.isAlive(botId)) await this.poll(state);
    return this.view(botId);
  }

  async view(botId: string) {
    const bot = await store.getBot(botId);
    if (!bot) throw notFound('Bot tidak ditemukan');
    const server = bot.serverId ? await store.getServer(bot.userId, bot.serverId) : null;
    return botView(bot, { serverName: server?.name ?? null });
  }

  async stopAll(): Promise<void> {
    for (const botId of [...this.running.keys()]) {
      try {
        await this.stop(botId, 'backend shutdown');
      } catch (error) {
        console.error(`[bot-manager] gagal menghentikan ${botId}:`, error);
      }
    }
  }

  private isAlive(botId: string): boolean {
    const state = this.running.get(botId);
    return Boolean(state && state.child.exitCode === null && !state.child.killed);
  }

  private async poll(state: RunningBot): Promise<void> {
    try {
      const response = await controlRequest(state.port, state.token, '/api/status');
      const lines: string[] = [];
      for (const item of response.results || []) lines.push(...(item.lines || []));
      const parsed = parseStatusLines(lines);
      const detail: BotStatusDetail = {
        ...state.detail,
        register: parsed.register || state.detail.register,
        joins: parsed.joins ? Number(parsed.joins) : state.detail.joins,
        version: parsed.versi || state.detail.version,
        dimension: parsed.dunia || state.detail.dimension,
        position: parsed.chunk || state.detail.position,
        health: parsed.health !== undefined ? Number(parsed.health) : state.detail.health,
        food: parsed.food !== undefined ? Number(parsed.food) : state.detail.food,
        error: parsed.error || undefined,
        uptime: parseUptime(parsed.uptime) || undefined
      };
      state.detail = detail;
      const nextStatus = statusFromWorker(parsed.status || 'idle', state.startedAt);
      const bot = await store.getBot(state.botId);
      if (!bot) return;
      if (bot.status !== nextStatus) {
        await store.updateBot(state.botId, { status: nextStatus, status_detail: JSON.stringify(detail) });
        this.emit(state.userId, 'bot:status', { botId: state.botId, status: nextStatus, detail });
      } else {
        await store.updateBot(state.botId, { status_detail: JSON.stringify(detail) });
      }
    } catch {
      // Worker bisa saja belum membuka API saat poll pertama; poll berikutnya akan mencoba lagi.
    }
  }

  private async handleLine(state: RunningBot, raw: string, forcedLevel?: string): Promise<void> {
    const clean = raw.replace(ANSI, '').trim();
    if (!clean) return;
    const match = clean.match(/^\[[^\]]+\]\s*([A-Z]+\s*)\s*(.*)$/);
    const tag = match ? match[1].trim().toUpperCase() : 'INFO';
    const message = match ? match[2] : clean;
    const level = forcedLevel || (tag === 'ERROR' ? 'ERROR' : tag === 'WARN' ? 'WARN' : tag === 'DEBUG' ? 'DEBUG' : 'INFO');
    const log = await this.addLog(state.botId, level, message);
    this.emit(state.userId, 'bot:log', { botId: state.botId, log });
  }

  private async addLog(botId: string, level: string, message: string) {
    return store.addBotLog(botId, level, message);
  }

  private async handleExit(state: RunningBot, code: number | null, signal: NodeJS.Signals | null): Promise<void> {
    if (state.pollTimer) clearInterval(state.pollTimer);
    if (this.running.get(state.botId) !== state) return;
    this.running.delete(state.botId);
    const bot = await store.getBot(state.botId);
    if (!bot) return;
    await this.finalizeStop(bot, state, code === 0 ? 'worker selesai' : `worker berhenti (${signal || `kode ${code}`})`);
  }

  private async finalizeStop(bot: BotRecord, state: RunningBot | undefined, reason: string): Promise<void> {
    if (state) this.running.delete(bot.id);
    const now = Date.now();
    const started = bot.startedAt ? new Date(bot.startedAt).getTime() : state?.startedAt || now;
    const uptime = Math.max(0, now - started);
    await store.updateBot(bot.id, {
      status: 'STOPPED',
      status_detail: JSON.stringify({ ...(state?.detail || bot.statusDetail), lastReason: reason }),
      pid: null,
      control_port: null,
      control_token: null,
      started_at: null,
      total_uptime_ms: bot.totalUptimeMs + uptime
    });
    await this.addLog(bot.id, 'INFO', `Worker berhenti: ${reason}`);
    this.emit(bot.userId, 'bot:status', { botId: bot.id, status: 'STOPPED' });
  }
}

export { sanitizeUsername };
