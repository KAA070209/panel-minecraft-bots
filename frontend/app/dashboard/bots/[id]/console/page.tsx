'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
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
import type { Bot, BotLog, BotStatus, ControlResult } from '@/lib/types';
import { formatDate, logTone } from '@/lib/utils';
import { Button, Card, DashboardHeader, PageLoader, StatusBadge } from '@/components/ui';
import { useBotEvents } from '@/components/useBotEvents';

const QUICK_COMMANDS = ['status', 'pos', 'inv', 'farm', 'fish', 'say Halo dari panel'];

function makeLog(botId: string, level: string, message: string): BotLog {
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    botId,
    level,
    message,
    createdAt: new Date().toISOString()
  };
}

export default function BotConsolePage() {
  const params = useParams();
  const id = String(params.id || '');
  const [bot, setBot] = useState<Bot | null>(null);
  const [logs, setLogs] = useState<BotLog[]>([]);
  const [command, setCommand] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [botData, logData] = await Promise.all([
        apiFetch<{ bot: Bot }>(`/api/bots/${id}`),
        apiFetch<{ logs: BotLog[] }>(`/api/bots/${id}/logs?limit=300`)
      ]);
      setBot(botData.bot);
      setLogs(logData.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat konsol.');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  useBotEvents({
    onConnection: setConnected,
    onStatus: (event) => {
      if (event.botId === id) {
        setBot((current) => (current ? { ...current, status: event.status } : current));
      }
    },
    onLog: (event) => {
      if (event.botId === id) setLogs((current) => [...current.slice(-499), event.log]);
    },
    onCommand: (event) => {
      if (event.botId !== id) return;
      const lines: BotLog[] = [makeLog(id, 'INFO', `perintah: ${event.line}`)];
      for (const result of event.result.results || []) {
        for (const line of result.lines || []) lines.push(makeLog(id, 'INFO', line));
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
      await apiFetch<ControlResult>(`/api/bots/${id}/command`, { method: 'POST', body: { line } });
      setLogs((current) => [...current.slice(-499), makeLog(id, 'OK', `perintah terkirim: ${line}`)]);
      if (lineValue === undefined) setCommand('');
      if (!connected) await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim perintah.');
    } finally {
      setBusy(false);
    }
  };

  const act = async (action: 'start' | 'stop' | 'restart') => {
    setBusy(true);
    setError('');
    try {
      await controlBot(id, action);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Gagal ${action} bot.`);
    } finally {
      setBusy(false);
    }
  };

  if (!bot) return <PageLoader label="Memuat konsol..." error={error} />;

  return (
    <div className="space-y-6">
      <DashboardHeader
        title={`Konsol · ${bot.name}`}
        subtitle={`${bot.serverName || `${bot.host}:${bot.port}`} · ${bot.username}`}
        actions={
          <>
            <Link href="/dashboard/bots">
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>Kembali</Button>
            </Link>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-xs text-slate-300">
              <StatusBadge status={bot.status as BotStatus} />
            </span>
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs ${
                connected ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'
              }`}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? 'Live' : 'Menyambung...'}
            </span>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <TerminalSquare className="h-4 w-4 text-brand-400" /> Live output
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-normal text-slate-500">{logs.length} baris</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bot.status === 'ONLINE' ? (
              <Button variant="outline" size="sm" loading={busy} onClick={() => void act('stop')} icon={<Square className="h-3.5 w-3.5" />}>Stop</Button>
            ) : (
              <Button variant="outline" size="sm" loading={busy} onClick={() => void act('start')} icon={<Play className="h-3.5 w-3.5" />}>Start</Button>
            )}
            <Button variant="outline" size="sm" loading={busy} onClick={() => void act('restart')} icon={<RotateCcw className="h-3.5 w-3.5" />}>Restart</Button>
            <Button variant="ghost" size="sm" onClick={() => setLogs([])} icon={<Eraser className="h-3.5 w-3.5" />}>Bersihkan tampilan</Button>
          </div>
        </div>

        <div className="h-[52vh] min-h-[320px] overflow-y-auto bg-black/40 px-4 py-4 font-mono text-xs leading-relaxed sm:text-[13px]">
          {logs.length === 0 ? (
            <p className="text-slate-600">Belum ada log. Jalankan bot untuk melihat aktivitas di sini.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="flex gap-2 border-b border-white/[0.02] py-0.5">
                <span className="shrink-0 text-slate-600">{formatDate(log.createdAt)}</span>
                <span className={`shrink-0 font-semibold ${logTone(log.level)}`}>{log.level.padEnd(5, ' ')}</span>
                <span className="whitespace-pre-wrap break-all text-slate-300">{log.message}</span>
              </div>
            ))
          )}
          <div ref={bottomRef} />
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
              value={command}
              onChange={(event) => setCommand(event.target.value)}
              disabled={busy}
              placeholder="Ketik perintah bot (misal: status)"
              className="flex-1 bg-transparent font-mono text-sm text-white placeholder:text-slate-600 outline-none disabled:opacity-50"
            />
            <Button type="submit" size="sm" loading={busy} icon={<Send className="h-3.5 w-3.5" />}>Kirim</Button>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500">Perintah cepat:</span>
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
        </div>
      </Card>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Circle className="h-2 w-2 fill-brand-400 text-brand-400" /> Log dikirim langsung dari proses bot ke browser melalui WebSocket.
      </div>
    </div>
  );
}
