import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { config } from './config';
import { reportLog, reportStatus } from './backend';

type BotStatus = 'CREATED' | 'QUEUED' | 'STARTING' | 'ONLINE' | 'STOPPING' | 'STOPPED' | 'RESTARTING' | 'DISCONNECTED' | 'RECOVERING' | 'ERROR';

interface BotProxyConfig {
  enabled: boolean;
  type: 'socks4' | 'socks5';
  host: string;
  port: number;
  username?: string | null;
  password?: string | null;
}

interface BotConfig {
  botId: string;
  userId: string;
  name: string;
  host: string;
  port: number;
  edition?: 'java' | 'bedrock';
  minecraftVersion?: string | null;
  authMode: 'offline' | 'microsoft';
  username: string;
  password?: string | null;
  controlToken?: string;
  proxy?: BotProxyConfig | null;
}

interface RunningBot {
  config: BotConfig;
  child: ChildProcessByStdio<null, Readable, Readable> | null;
  containerId: string | null;
  status: BotStatus;
  detail: Record<string, unknown>;
  startedAt: number;
  buffer: string;
  pollTimer: NodeJS.Timeout | null;
  controlPort: number;
  controlToken: string;
}

const ANSI = /\u001b\[[0-9;]*m/g;
const running = new Map<string, RunningBot>();

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function controlRequest(port: number, token: string, apiPath: string, method: 'GET' | 'POST' = 'GET', body?: unknown) {
  const res = await fetch(`http://127.0.0.1:${port}${apiPath}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(6000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || `Control ${res.status}`);
  return data as any;
}

function parseStatusLines(lines: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of lines || []) {
    const match = String(line).match(/^\s*([^:]+?)\s*:\s*(.*)$/);
    if (match) result[match[1].trim().toLowerCase()] = match[2].trim();
  }
  return result;
}

function parseUptime(value: string | undefined): number {
  if (!value || /^n\/a$/i.test(value)) return 0;
  let ms = 0;
  const patterns: Array<[RegExp, number]> = [
    [/(\d+)\s*d/i, 86400000],
    [/(\d+)\s*h/i, 3600000],
    [/(\d+)\s*m(?!s)/i, 60000],
    [/(\d+)\s*s/i, 1000]
  ];
  for (const [regex, multiplier] of patterns) {
    const match = value.match(regex);
    if (match) ms += Number(match[1]) * multiplier;
  }
  return ms;
}

function statusFromWorker(raw: string, startedAt: number): BotStatus {
  switch (String(raw || '').toLowerCase()) {
    case 'online':
      return 'ONLINE';
    case 'authenticated':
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


async function pushStatus(bot: RunningBot) {
  try {
    await reportStatus(bot.config.botId, {
      status: bot.status,
      containerId: bot.containerId,
      detail: bot.detail
    });
  } catch (error) {
    console.error(`[worker] gagal kirim status ${bot.config.botId}:`, (error as Error).message);
  }
}

async function pushLog(botId: string, level: string, message: string) {
  try {
    await reportLog(botId, level, message);
  } catch {
    // jangan ganggu proses bot karena logging gagal
  }
}

async function poll(bot: RunningBot) {
  try {
    const response = await controlRequest(bot.controlPort, bot.controlToken, '/api/status');
    const lines: string[] = [];
    for (const item of response.results || []) lines.push(...(item.lines || []));
    const parsed = parseStatusLines(lines);
    bot.detail = {
      ...bot.detail,
      register: parsed.register || bot.detail.register,
      joins: parsed.joins ? Number(parsed.joins) : bot.detail.joins,
      version: parsed.versi || bot.detail.version,
      dimension: parsed.dunia || bot.detail.dimension,
      position: parsed.chunk || bot.detail.position,
      health: parsed.health !== undefined ? Number(parsed.health) : bot.detail.health,
      food: parsed.food !== undefined ? Number(parsed.food) : bot.detail.food,
      error: parsed.error || undefined,
      uptime: parseUptime(parsed.uptime) || undefined
    };
    const next = statusFromWorker(parsed.status || 'idle', bot.startedAt);
    if (next !== bot.status) {
      bot.status = next;
      await pushStatus(bot);
    }
  } catch {
    // worker bot mungkin belum siap
  }
}

function attachOutput(bot: RunningBot, child: ChildProcessByStdio<null, Readable, Readable>) {
  const handleOutput = (chunk: Buffer, stream: 'stdout' | 'stderr') => {
    bot.buffer += chunk.toString('utf8');
    const lines = bot.buffer.split(/\r?\n/);
    bot.buffer = lines.pop() || '';
    for (const line of lines) {
      const clean = line.replace(ANSI, '').trim();
      if (!clean) continue;
      const match = clean.match(/^\[[^\]]+\]\s*([A-Z]+\s*)\s*(.*)$/);
      const tag = match ? match[1].trim().toUpperCase() : 'INFO';
      const message = match ? match[2] : clean;
      const level = stream === 'stderr' || tag === 'ERROR' ? 'ERROR' : tag === 'WARN' ? 'WARN' : 'INFO';
      void pushLog(bot.config.botId, level, message);
    }
  };
  child.stdout.on('data', (c: Buffer) => handleOutput(c, 'stdout'));
  child.stderr.on('data', (c: Buffer) => handleOutput(c, 'stderr'));
}

async function finalizeStop(bot: RunningBot, reason: string) {
  if (bot.pollTimer) clearInterval(bot.pollTimer);
  bot.pollTimer = null;
  bot.status = 'STOPPED';
  bot.detail = { ...bot.detail, lastReason: reason };
  bot.child = null;
  bot.containerId = null;
  await pushLog(bot.config.botId, 'INFO', `Bot berhenti: ${reason}`);
  await pushStatus(bot);
  running.delete(bot.config.botId);
}

let bedrockInstallPromise: Promise<void> | null = null;

async function ensureBedrockProtocol(botWorkerDir: string): Promise<void> {
  const marker = path.join(botWorkerDir, 'node_modules', 'bedrock-protocol', 'package.json');
  if (fs.existsSync(marker)) return;
  if (bedrockInstallPromise) return bedrockInstallPromise;

  bedrockInstallPromise = (async () => {
    console.log('[worker] bedrock-protocol belum terpasang, menjalankan npm install...');
    await new Promise<void>((resolve, reject) => {
      const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const child = spawn(npmCmd, ['install', '--omit=dev'], {
        cwd: botWorkerDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          // raknet-native adalah dependency bedrock-protocol tapi kita pakai
          // raknetBackend jsp-raknet; lewati build native agar install tidak
          // gagal di environment tanpa toolchain C++.
          SKIP_BUILD: '1'
        }
      });
      let output = '';
      child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString('utf8'); });
      child.stderr.on('data', (chunk: Buffer) => { output += chunk.toString('utf8'); });
      child.on('error', reject);
      child.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`npm install gagal (kode ${code})${output ? `: ${output.slice(-500)}` : ''}`));
      });
    });
    try {
      if (!fs.existsSync(marker)) {
        throw new Error('bedrock-protocol masih belum ditemukan setelah npm install');
      }
      console.log('[worker] bedrock-protocol berhasil dipasang.');
    } catch (error) {
      console.error('[worker] gagal memasang bedrock-protocol:', (error as Error).message);
      throw error;
    }
  })().finally(() => {
    bedrockInstallPromise = null;
  });

  return bedrockInstallPromise;
}

export async function startBot(cfg: BotConfig) {
  if (running.has(cfg.botId)) {
    const existing = running.get(cfg.botId)!;
    if (existing.child && existing.child.exitCode === null) {
      return { ok: true, status: existing.status, containerId: existing.containerId, detail: existing.detail };
    }
  }

  fs.mkdirSync(config.runtimeDir, { recursive: true });
  const controlPort = await findFreePort();
  const controlToken = cfg.controlToken || crypto.randomBytes(24).toString('hex');
  const configPath = path.join(config.runtimeDir, `${cfg.botId}.json`);
  const isBedrock = cfg.edition === 'bedrock';
  const authMode = isBedrock ? 'microsoft' : cfg.authMode;
  if (isBedrock) {
    const bedrockPkg = path.join(config.botWorkerDir, 'node_modules', 'bedrock-protocol', 'package.json');
    if (!fs.existsSync(bedrockPkg)) {
      await pushLog(cfg.botId, 'INFO', 'Dependensi Bedrock belum terpasang, memasang bedrock-protocol...');
      await ensureBedrockProtocol(config.botWorkerDir);
      await pushLog(cfg.botId, 'INFO', 'Dependensi Bedrock berhasil dipasang.');
    }
  }
  const botConfig = {
    server: { host: cfg.host, port: cfg.port },
    account: { username: cfg.username },
    edition: isBedrock ? 'bedrock' : 'java',
    authMode,
    version: cfg.minecraftVersion || null,
    proxy: cfg.proxy?.enabled
      ? {
          enabled: true,
          type: cfg.proxy.type || 'socks5',
          host: cfg.proxy.host,
          port: cfg.proxy.port,
          username: cfg.proxy.username || null,
          password: cfg.proxy.password || null
        }
      : { enabled: false },
    register: {
      enabled: !isBedrock && authMode !== 'microsoft',
      mode: 'auto',
      password: cfg.password || '',
      delayMs: 1500,
      retryMs: 6000,
      maxAttempts: 3,
      maxAuthFailures: 3
    },
    startup: { stopAll: true },
    afk: { mode: 'safe' },
    survival: {
      autoEat: true,
      rescue: true,
      backOnDeath: true,
      backCommand: '/back',
      backDelayMs: 1000,
      backTimeoutMs: 15000,
      backRetryCount: 2,
      backRetryIntervalMs: 1500
    },
    alchemy: {
      enabled: false,
      loopMs: 250,
      retryMs: 1000,
      idleRetryMs: 1500,
      items: ['golden_apple', 'enchanted_golden_apple']
    },
    bedrock: { connectTimeoutMs: 30000, skipPing: true },
    join: { spawnTimeoutMs: 90000, autoJoin: true, autoReconnect: true },
    reconnect: { baseMs: 6000, maxMs: 180000, factor: 1.8, jitter: 0.3, maxAttempts: 0 },
    logging: { level: 'info', file: null, color: false, logChat: true },
    api: { enabled: true, host: '127.0.0.1', port: controlPort, token: controlToken, logRequests: false }
  };
  fs.writeFileSync(configPath, JSON.stringify(botConfig, null, 2), { encoding: 'utf8', mode: 0o600 });

  const entry = path.resolve(
    config.botWorkerDir,
    isBedrock ? config.botWorkerBedrockEntry : config.botWorkerEntry
  );
  if (!fs.existsSync(entry)) {
    throw new Error(`Worker mc-afk-bot tidak ditemukan: ${entry}`);
  }

  const child = spawn(process.execPath, [entry], {
    cwd: config.botWorkerDir,
    env: {
      ...process.env,
      MC_CONFIG: configPath,
      MC_NO_ENV_FILE: '1',
      MC_MODE: 'single',
      MC_EDITION: isBedrock ? 'bedrock' : 'java',
      MC_API: '1',
      MC_API_HOST: '127.0.0.1',
      MC_API_PORT: String(controlPort),
      MC_API_TOKEN: controlToken
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const state: RunningBot = {
    config: cfg,
    child,
    containerId: `proc-${child.pid || crypto.randomUUID().slice(0, 8)}`,
    status: 'STARTING',
    detail: { workerId: config.workerId },
    startedAt: Date.now(),
    buffer: '',
    pollTimer: null,
    controlPort,
    controlToken
  };
  running.set(cfg.botId, state);
  attachOutput(state, child);

  child.on('error', (error) => {
    void pushLog(cfg.botId, 'ERROR', `Proses bot gagal: ${error.message}`);
  });
  child.on('exit', (code, signal) => {
    const reason = code === 0 ? 'proses selesai' : `proses berhenti (${signal || `kode ${code}`})`;
    void finalizeStop(state, reason);
  });

  await pushLog(cfg.botId, 'INFO', `Worker ${config.workerName} menjalankan bot ${cfg.username}@${cfg.host}:${cfg.port}.`);
  await pushStatus(state);

  state.pollTimer = setInterval(() => void poll(state), 4000);
  state.pollTimer.unref?.();
  void poll(state);

  return { ok: true, status: state.status, containerId: state.containerId, detail: state.detail };
}

export async function stopBot(botId: string, reason = 'dimatikan') {
  const bot = running.get(botId);
  if (!bot) return { ok: true, status: 'STOPPED' };
  bot.status = 'STOPPING';
  await pushStatus(bot);

  try {
    await controlRequest(bot.controlPort, bot.controlToken, '/api/command', 'POST', { line: 'shutdown' });
  } catch {
    bot.child?.kill('SIGTERM');
  }

  await Promise.race([
    new Promise<void>((resolve) => bot.child?.once('exit', () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, 3000))
  ]);
  if (bot.child && bot.child.exitCode === null) {
    bot.child.kill('SIGKILL');
    await new Promise<void>((resolve) => setTimeout(resolve, 300));
  }
  if (running.has(botId)) await finalizeStop(bot, reason);
  return { ok: true, status: 'STOPPED' };
}

export async function restartBot(botId: string, updates?: Partial<BotConfig>) {
  const bot = running.get(botId);
  if (!bot) throw new Error('Bot tidak sedang berjalan di worker ini');
  const cfg = { ...bot.config, ...updates, botId: bot.config.botId, userId: bot.config.userId };
  await stopBot(botId, 'restart');
  return startBot(cfg);
}

export async function commandBot(botId: string, line: string) {
  const bot = running.get(botId);
  if (!bot || !bot.child || bot.child.exitCode !== null) throw new Error('Bot tidak sedang berjalan');
  const result = await controlRequest(bot.controlPort, bot.controlToken, '/api/command', 'POST', { line });
  await pushLog(botId, 'INFO', `perintah: ${line}`);
  return result;
}

export async function getBotStatus(botId: string) {
  const bot = running.get(botId);
  if (!bot) return { ok: true, status: 'STOPPED', detail: {} };
  await poll(bot);
  return { ok: true, status: bot.status, containerId: bot.containerId, detail: bot.detail };
}

export function getActiveCount() {
  let count = 0;
  for (const bot of running.values()) {
    if (bot.child && bot.child.exitCode === null) count += 1;
  }
  return count;
}

export function getResourceUsage() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memoryUsage = totalMem > 0 ? ((totalMem - freeMem) / totalMem) * 100 : 0;
  const load = os.loadavg()[0] || 0;
  const cpuUsage = Math.min(100, (load / Math.max(1, os.cpus().length)) * 100);
  return {
    cpuUsage: Math.round(cpuUsage * 10) / 10,
    memoryUsage: Math.round(memoryUsage * 10) / 10
  };
}

export async function stopAllBots() {
  for (const botId of [...running.keys()]) {
    try {
      await stopBot(botId, 'worker shutdown');
    } catch (error) {
      console.error(`[worker] gagal stop ${botId}:`, error);
    }
  }
}