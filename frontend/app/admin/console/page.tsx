'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eraser, Send, TerminalSquare, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { Bot } from '@/lib/types';
import { formatTime } from '@/lib/utils';
import { Button, Card, DashboardHeader, PageLoader, StatusBadge } from '@/components/ui';

const QUICK_COMMANDS = ['say Halo semua', 'status', 'pos', 'stop', 'farm', 'fish', 'alchemy on'];

interface BroadcastResultItem {
  botId: string;
  botName: string;
  ownerId: string;
  status: string;
  skipped?: boolean;
  reason?: string;
  ok?: boolean;
  result?: { ok?: boolean; error?: string; results?: Array<{ name: string; ok: boolean; lines: string[] }> };
  error?: string;
}

interface BroadcastResponse {
  ok: boolean;
  line: string;
  summary: { total: number; sent: number; failed: number; skipped: number };
  results: BroadcastResultItem[];
}

interface ConsoleEntry {
  id: string;
  at: string;
  kind: 'command' | 'info' | 'success' | 'warn' | 'error';
  text: string;
}

function entry(kind: ConsoleEntry['kind'], text: string): ConsoleEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    kind,
    text
  };
}

function tone(kind: ConsoleEntry['kind']) {
  if (kind === 'success') return 'text-emerald-300';
  if (kind === 'warn') return 'text-amber-300';
  if (kind === 'error') return 'text-rose-300';
  if (kind === 'command') return 'text-brand-300';
  return 'text-slate-300';
}

export default function AdminBroadcastConsolePage() {
  const [bots, setBots] = useState<Bot[] | null>(null);
  const [command, setCommand] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState<ConsoleEntry[]>([
    entry('info', 'Konsol semua bot siap. Perintah akan dikirim ke semua bot yang sedang berjalan.')
  ]);
  const logScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadBots = useCallback(async () => {
    try {
      const data = await apiFetch<{ bots: Bot[] }>('/api/admin/bots');
      setBots(data.bots);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar bot.');
    }
  }, []);

  useEffect(() => {
    void loadBots();
  }, [loadBots]);

  useEffect(() => {
    // Scroll hanya kontainer log, jangan geser seluruh halaman (penting di mobile).
    const el = logScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [entries.length]);

  const append = (items: ConsoleEntry[]) => {
    setEntries((current) => [...current.slice(-800), ...items]);
  };

  const send = async (lineValue?: string) => {
    const line = (lineValue ?? command).trim();
    if (!line || busy) return;
    setBusy(true);
    setError('');
    append([entry('command', `> ${line}`)]);
    try {
      const response = await apiFetch<BroadcastResponse>('/api/admin/broadcast-command', {
        method: 'POST',
        body: { line }
      });

      const next: ConsoleEntry[] = [
        entry(
          response.summary.failed > 0 ? 'warn' : 'success',
          `Ringkasan: ${response.summary.sent} terkirim, ${response.summary.failed} gagal, ${response.summary.skipped} dilewati, total ${response.summary.total} bot.`
        )
      ];

      for (const item of response.results) {
        if (item.skipped) {
          next.push(entry('warn', `[SKIP] ${item.botName} (${item.status}) - ${item.reason || 'dilewati'}`));
          continue;
        }
        if (item.ok) {
          next.push(entry('success', `[OK] ${item.botName}`));
          for (const r of item.result?.results || []) {
            for (const lineText of r.lines || []) {
              next.push(entry('info', `  ${item.botName}: ${lineText}`));
            }
          }
          if (item.result && item.result.ok === false && item.result.error) {
            next.push(entry('warn', `  ${item.botName}: ${item.result.error}`));
          }
        } else {
          next.push(entry('error', `[GAGAL] ${item.botName} - ${item.error || 'unknown error'}`));
        }
      }

      append(next);
      if (lineValue === undefined) setCommand('');
      await loadBots();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengirim perintah broadcast.';
      setError(message);
      append([entry('error', `Error: ${message}`)]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  if (!bots) return <PageLoader label="Memuat konsol semua bot..." error={error} />;

  const runningCount = bots.filter((bot) =>
    ['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status)
  ).length;

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Konsol Semua Bot"
        subtitle={`Kirim perintah ke semua bot admin. ${runningCount} dari ${bots.length} bot sedang dalam status dapat menerima perintah.`}
        actions={
          <>
            <Link href="/admin">
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>
                Kembali
              </Button>
            </Link>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-xs text-slate-300">
              <Users className="h-3.5 w-3.5" /> {bots.length} bot
            </span>
          </>
        }
      />

      {error ? (
        <div className="animate-fade-in rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card className="smooth-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <TerminalSquare className="h-4 w-4 text-brand-400" /> Output broadcast
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-normal text-slate-500">
                {entries.length} baris
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEntries([])} icon={<Eraser className="h-3.5 w-3.5" />}>
              Bersihkan tampilan
            </Button>
          </div>

          <div ref={logScrollRef} className="h-[52dvh] min-h-[240px] overflow-y-auto overscroll-contain bg-black/40 px-4 py-4 font-mono text-xs leading-relaxed sm:text-[13px]">
            {entries.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap gap-x-2 gap-y-0.5 border-b border-white/[0.02] py-0.5 hover:bg-white/[0.02]"
              >
                <span className="shrink-0 tabular-nums text-slate-600">{formatTime(item.at)}</span>
                <span className={`min-w-0 whitespace-pre-wrap break-words ${tone(item.kind)}`}>{item.text}</span>
              </div>
            ))}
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
                placeholder="Ketik perintah untuk semua bot (misal: say /survival)"
                className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white placeholder:text-slate-600 outline-none disabled:opacity-50"
              />
              <Button type="submit" size="sm" loading={busy} icon={<Send className="h-3.5 w-3.5" />}>
                Kirim ke Semua
              </Button>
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
            <p className="mt-3 text-[11px] text-slate-500">
              Catatan: perintah dikirim ke bot dengan status dapat menerima perintah. Bot yang offline/dihentikan akan dilewati.
            </p>
          </div>
        </Card>

        <Card className="smooth-card overflow-hidden">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold text-white">Target bot</h2>
            <p className="mt-1 text-xs text-slate-500">Daftar bot yang akan menerima perintah broadcast.</p>
          </div>
          <div className="max-h-[70vh] overflow-y-auto divide-y divide-white/5">
            {bots.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Belum ada bot.</p>
            ) : (
              bots.map((bot) => {
                const canCommand = ['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status);
                return (
                  <div key={bot.id} className="px-5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{bot.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {bot.owner?.email || '—'} · {bot.host}:{bot.port}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge status={bot.status} />
                        <span className={`text-[11px] ${canCommand ? 'text-emerald-300' : 'text-slate-500'}`}>
                          {canCommand ? 'Siap' : 'Dilewati'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
