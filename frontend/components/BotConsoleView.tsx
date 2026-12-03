'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Circle,
  Eraser,
  Play,
  RotateCcw,
  Send,
  Square,
  TerminalSquare,
  Wifi,
  WifiOff
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { controlBot } from '@/lib/botActions';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import type { Bot, BotLog, BotStatus, ControlResult } from '@/lib/types';
import { formatDate, formatTime, logTone } from '@/lib/utils';
import { Button, Card, DashboardHeader, PageLoader, StatusBadge } from '@/components/ui';
import { useBotEvents } from '@/components/useBotEvents';

const QUICK_COMMANDS = ['status', 'pos', 'inv', 'farm', 'fish', 'alchemy on', 'say Halo dari panel'];

const BOT_COMMANDS = [
  { cmd: '!help', desc: 'daftar perintah' },
  { cmd: '!status [nama]', desc: 'status koneksi' },
  { cmd: '!pos [nama]', desc: 'posisi, health, food' },
  { cmd: '!stats [nama]', desc: 'statistik AFK/pukul/panah/panen' },
  { cmd: '!look [nama] <yaw> [pitch]', desc: 'putar kepala' },
  { cmd: '!walk [nama] <arah> [ms]', desc: 'gerakkan bot' },
  { cmd: '!halts [nama]', desc: 'hentikan gerakan' },
  { cmd: '!idle [nama]', desc: 'faksa aksi anti-AFK' },
  { cmd: '!eat [nama]', desc: 'faksa makan' },
  { cmd: '!rescue [nama]', desc: 'selamatkan dari bahaya' },
  { cmd: '!attack [nama|all] [on|off]', desc: 'pukul mob otomatis' },
  { cmd: '!archery [nama|all] [on|off]', desc: 'tembak mob pakai bow' },
  { cmd: '!archeryon [nama|all]', desc: 'nyalakan auto-archery' },
  { cmd: '!archeryoff [nama|all]', desc: 'matikan auto-archery' },
  { cmd: '!buy [nama|all]', desc: 'beli item shop' },
  { cmd: '!dump [nama|all]', desc: 'buang isi inventory' },
  { cmd: '!inv [nama] [filter] [max]', desc: 'lihat isi inventory' },
  { cmd: '!invall [filter] [max]', desc: 'inventory semua bot' },
  { cmd: '!harvest [nama|all]', desc: 'panen lahan sekarang' },
  { cmd: '!harveststop [nama|all]', desc: 'batalkan siklus panen' },
  { cmd: '!farm [nama|all] [on|off]', desc: 'status auto-panen' },
  { cmd: '!farmon [nama|all]', desc: 'nyalakan auto-panen' },
  { cmd: '!farmoff [nama|all]', desc: 'matikan auto-panen' },
  { cmd: '!fish [nama|all] [on|off]', desc: 'status auto-mancing' },
  { cmd: '!fishon [nama|all]', desc: 'nyalakan auto-mancing' },
  { cmd: '!fishoff [nama|all]', desc: 'matikan auto-mancing' },
  { cmd: '!forage [nama|all] [on|off]', desc: 'status auto-foraging (tebang log pakai kapak)' },
  { cmd: '!forageon [nama|all]', desc: 'nyalakan auto-foraging' },
  { cmd: '!forageoff [nama|all]', desc: 'matikan auto-foraging' },
  { cmd: '!alchemy [nama|all] [on|off]', desc: 'makan golden apple sampai habis' },
  { cmd: '!alchemyon [nama|all]', desc: 'nyalakan auto-alchemy' },
  { cmd: '!alchemyoff [nama|all]', desc: 'matikan auto-alchemy' },
  { cmd: '!stop [nama|all]', desc: 'berhenti total (panen, pukul, panah, mancing, mining, foraging, alchemy, gerak)' },
  { cmd: '!say [nama] <pesan>', desc: 'kirim chat' },
  { cmd: '!sayall <pesan>', desc: 'chat ke semua bot' },
  { cmd: '!solve [nama] <soal>', desc: 'jawab soal (tidak dikirim ke server)' },
  { cmd: '!id', desc: 'ID channel/server + daftar channel yang diizinkan' },
  { cmd: '!restart [nama|all]', desc: 'sambung ulang bot' },
  { cmd: '!shutdown <nama>', desc: 'matikan satu bot' }
];

function makeLog(botId: string, level: string, message: string): BotLog {
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    botId,
    level,
    message,
    createdAt: new Date().toISOString()
  };
}

export function BotConsoleView({
  botId,
  mode = 'user',
  backHref = '/dashboard/bots'
}: {
  botId: string;
  mode?: 'user' | 'admin';
  backHref?: string;
}) {
  const { language } = useLanguage();
  const [bot, setBot] = useState<Bot | null>(null);
  const [logs, setLogs] = useState<BotLog[]>([]);
  const [command, setCommand] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const logScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const apiBase = mode === 'admin' ? '/api/admin/bots' : '/api/bots';

  const load = useCallback(async () => {
    try {
      const [botData, logData] = await Promise.all([
        apiFetch<{ bot: Bot }>(`${apiBase}/${botId}`),
        apiFetch<{ logs: BotLog[] }>(`${apiBase}/${botId}/logs?limit=300`)
      ]);
      setBot(botData.bot);
      setLogs(logData.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal memuat konsol.', language));
    }
  }, [apiBase, botId, language]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // Scroll hanya kontainer log, jangan geser seluruh halaman (penting di mobile).
    const el = logScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [logs.length]);

  useBotEvents({
    onConnection: setConnected,
    onStatus: (event) => {
      if (event.botId === botId) {
        setBot((current) => (current ? { ...current, status: event.status } : current));
      }
    },
    onLog: (event) => {
      if (event.botId === botId) setLogs((current) => [...current.slice(-499), event.log]);
    },
    onCommand: (event) => {
      if (event.botId !== botId) return;
      const lines: BotLog[] = [makeLog(botId, 'INFO', `perintah: ${event.line}`)];
      for (const result of event.result.results || []) {
        for (const line of result.lines || []) lines.push(makeLog(botId, 'INFO', line));
      }
      setLogs((current) => [...current.slice(-499), ...lines]);
    }
  });

  const send = async (lineValue?: string) => {
    const line = (lineValue ?? command).trim();
    if (!line || busy) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch<ControlResult>(`${apiBase}/${botId}/command`, { method: 'POST', body: { line } });
      setLogs((current) => [...current.slice(-499), makeLog(botId, 'OK', t('perintah terkirim: {line}', language, { line }))]);
      if (lineValue === undefined) setCommand('');
      if (!connected) await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal mengirim perintah.', language));
    } finally {
      setBusy(false);
    }
  };

  const act = async (action: 'start' | 'stop' | 'restart') => {
    setBusy(true);
    setError('');
    try {
      if (mode === 'admin') {
        await apiFetch(`${apiBase}/${botId}/${action}`, { method: 'POST' });
      } else {
        await controlBot(botId, action);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Gagal ${action} bot.`);
    } finally {
      setBusy(false);
    }
  };

  if (!bot) return <PageLoader label={t('Memuat konsol...', language)} error={error} />;

  const ownerLabel = bot.owner ? `${bot.owner.name} (${bot.owner.email})` : null;

  return (
    <div className="space-y-6">
      <DashboardHeader
        title={t('Konsol · {name}', language, { name: bot.name })}
        subtitle={`${bot.serverName || `${bot.host}:${bot.port}`} · ${bot.username}${ownerLabel ? ` · ${ownerLabel}` : ''}`}
        actions={
          <>
            <Link href={backHref}>
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>{t('Kembali', language)}</Button>
            </Link>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-xs text-slate-300">
              <StatusBadge status={bot.status as BotStatus} />
            </span>
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs transition-colors duration-300 ${
                connected ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span className={`absolute inline-flex h-full w-full rounded-full ${connected ? 'animate-ping bg-emerald-400 opacity-60' : 'bg-rose-400 opacity-40'}`} />
                <span className={`relative inline-flex h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              </span>
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? 'Live' : t('Menyambung...', language)}
            </span>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}

      <Card className="overflow-hidden smooth-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <TerminalSquare className="h-4 w-4 text-brand-400" /> {t('Live output', language)}
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-normal text-slate-500">{t('{count} baris', language, { count: logs.length })}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bot.status === 'ONLINE' ? (
              <Button variant="outline" size="sm" loading={busy} onClick={() => void act('stop')} icon={<Square className="h-3.5 w-3.5" />}>Stop</Button>
            ) : (
              <Button variant="outline" size="sm" loading={busy} onClick={() => void act('start')} icon={<Play className="h-3.5 w-3.5" />}>Start</Button>
            )}
            <Button variant="outline" size="sm" loading={busy} onClick={() => void act('restart')} icon={<RotateCcw className="h-3.5 w-3.5" />}>Restart</Button>
            <Button variant="ghost" size="sm" onClick={() => setLogs([])} icon={<Eraser className="h-3.5 w-3.5" />}>{t('Bersihkan tampilan', language)}</Button>
          </div>
        </div>

        <div ref={logScrollRef} className="h-[52dvh] min-h-[240px] overflow-y-auto overscroll-contain bg-black/40 px-4 py-4 font-mono text-xs leading-relaxed sm:text-[13px]">
          {logs.length === 0 ? (
            <p className="text-slate-600">{t('Belum ada log. Jalankan bot untuk melihat aktivitas di sini.', language)}</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="log-enter flex flex-wrap gap-x-2 gap-y-0.5 border-b border-white/[0.02] py-0.5 transition-colors duration-150 hover:bg-white/[0.02]">
                <span className="hidden shrink-0 tabular-nums text-slate-600 sm:inline">{formatDate(log.createdAt, language)}</span>
                <span className="shrink-0 tabular-nums text-slate-600 sm:hidden">{formatTime(log.createdAt, language)}</span>
                <span className={`shrink-0 font-semibold ${logTone(log.level)}`}>{log.level.padEnd(5, ' ')}</span>
                <span className="min-w-0 whitespace-pre-wrap break-words text-slate-300">{log.message}</span>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-white/10 p-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2 focus-within:border-brand-400/60"
          >
            <span className="font-mono text-sm text-brand-400">❯</span>
            <input
              ref={inputRef}
              value={command}
              onChange={(event) => setCommand(event.target.value)}
              disabled={busy}
              placeholder={t('Ketik perintah bot (misal: status)', language)}
              className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white placeholder:text-slate-600 outline-none disabled:opacity-50"
            />
            <Button type="submit" size="sm" loading={busy} icon={<Send className="h-3.5 w-3.5" />}>{t('Kirim', language)}</Button>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500">{t('Perintah cepat:', language)}</span>
            {QUICK_COMMANDS.map((quick) => (
              <button
                key={quick}
                type="button"
                disabled={busy}
                onClick={() => void send(quick)}
                className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1 font-mono text-[11px] text-slate-400 transition hover:border-brand-400/40 hover:text-brand-300 disabled:opacity-50"
              >
                {quick}
              </button>
            ))}
          </div>

          <details open className="mt-4 rounded-xl border border-white/10 bg-white/[0.02]">
            <summary className="cursor-pointer select-none px-3 py-2 text-xs font-medium text-slate-300 hover:text-white">
              {t('Daftar perintah bot', language)}
            </summary>
            <div className="max-h-64 overflow-y-auto overscroll-contain border-t border-white/10 px-3 py-2">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {BOT_COMMANDS.map((item) => (
                  <button
                    key={item.cmd}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const botName = bot?.username ?? '';
                      const filled = item.cmd
                        .replace(/^!/, '')
                        .replace(/\[nama\|all\]/g, botName)
                        .replace(/\[nama\]/g, botName)
                        .replace(/\s+/g, ' ')
                        .trim();
                      setCommand(filled);
                      inputRef.current?.focus();
                    }}
                    className="flex min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/[0.04] disabled:opacity-50"
                    title={`Isi perintah: ${item.cmd}`}
                  >
                    <code className="min-w-0 break-words font-mono text-[11px] text-brand-300">{item.cmd}</code>
                    <span className="min-w-0 text-[11px] text-slate-500">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </details>
        </div>
      </Card>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Circle className="h-2 w-2 fill-brand-400 text-brand-400" /> {t('Log dikirim langsung dari proses bot ke browser melalui WebSocket.', language)}
      </div>
    </div>
  );
}
