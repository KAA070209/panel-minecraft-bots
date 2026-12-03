'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eraser, Send, TerminalSquare, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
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

export default function BotsBroadcastConsolePage() {
  const { language } = useLanguage();
  const [bots, setBots] = useState<Bot[] | null>(null);
  const [command, setCommand] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState<ConsoleEntry[]>([
    entry(
      'info',
      language === 'id'
        ? 'Konsol semua bot siap. Perintah akan dikirim ke semua bot yang sedang berjalan.'
        : 'All-bot console ready. Commands will be sent to all running bots.'
    )
  ]);
  const logScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadBots = useCallback(async () => {
    try {
      const data = await apiFetch<{ bots: Bot[] }>('/api/bots');
      setBots(data.bots);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal memuat daftar bot.', language));
    }
  }, [language]);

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
      const response = await apiFetch<BroadcastResponse>('/api/bots/command-all', {
        method: 'POST',
        body: { line }
      });

      const next: ConsoleEntry[] = [
        entry(
          response.summary.failed > 0 ? 'warn' : 'success',
          language === 'id'
            ? `Ringkasan: ${response.summary.sent} terkirim, ${response.summary.failed} gagal, ${response.summary.skipped} dilewati, total ${response.summary.total} bot.`
            : `Summary: ${response.summary.sent} sent, ${response.summary.failed} failed, ${response.summary.skipped} skipped, ${response.summary.total} bots total.`
        )
      ];

      for (const item of response.results) {
        if (item.skipped) {
          next.push(entry('warn', `[SKIP] ${item.botName} (${item.status}) - ${item.reason || 'skipped'}`));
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
          next.push(entry('error', `[${language === 'id' ? 'GAGAL' : 'FAILED'}] ${item.botName} - ${item.error || 'unknown error'}`));
        }
      }

      append(next);
      if (lineValue === undefined) setCommand('');
      await loadBots();
    } catch (err) {
      const message = err instanceof Error ? err.message : t('Gagal mengirim perintah.', language);
      setError(message);
      append([entry('error', `Error: ${message}`)]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  if (!bots) return <PageLoader label={t('Memuat konsol...', language)} error={error} />;

  const runningCount = bots.filter((bot) =>
    ['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status)
  ).length;

  return (
    <div className="space-y-6">
      <DashboardHeader
        title={language === 'id' ? 'Kontrol Semua Bot' : 'Control All Bots'}
        subtitle={
          language === 'id'
            ? `Kirim perintah ke semua bot Anda. ${runningCount} dari ${bots.length} bot sedang dalam status dapat menerima perintah.`
            : `Send commands to all your bots. ${runningCount} of ${bots.length} bots are currently able to receive commands.`
        }
        actions={
          <>
            <Link href="/dashboard/bots">
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>
                {t('Kembali', language)}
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
              <TerminalSquare className="h-4 w-4 text-brand-400" /> {language === 'id' ? 'Output broadcast' : 'Broadcast output'}
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-normal text-slate-500">
                {entries.length} {language === 'id' ? 'baris' : 'lines'}
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEntries([])} icon={<Eraser className="h-3.5 w-3.5" />}>
              {t('Bersihkan tampilan', language)}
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
                placeholder={language === 'id' ? 'Ketik perintah untuk semua bot (misal: say Halo)' : 'Type a command for all bots (e.g. say Hello)'}
                className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white placeholder:text-slate-600 outline-none disabled:opacity-50"
              />
              <Button type="submit" size="sm" loading={busy} icon={<Send className="h-3.5 w-3.5" />}>
                {language === 'id' ? 'Kirim ke Semua' : 'Send to All'}
              </Button>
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
            <p className="mt-3 text-[11px] text-slate-500">
              {language === 'id'
                ? 'Catatan: perintah dikirim ke bot dengan status dapat menerima perintah. Bot yang offline/dihentikan akan dilewati.'
                : 'Note: commands are sent to bots that can receive commands. Offline/stopped bots will be skipped.'}
            </p>
          </div>
        </Card>

        <Card className="smooth-card overflow-hidden">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold text-white">{language === 'id' ? 'Target bot' : 'Target bots'}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {language === 'id' ? 'Daftar bot yang akan menerima perintah.' : 'Bots that will receive the command.'}
            </p>
          </div>
          <div className="max-h-[70vh] overflow-y-auto divide-y divide-white/5">
            {bots.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">{t('Belum ada bot', language)}</p>
            ) : (
              bots.map((bot) => {
                const canCommand = ['STARTING', 'ONLINE', 'RESTARTING', 'RECOVERING', 'DISCONNECTED'].includes(bot.status);
                return (
                  <div key={bot.id} className="px-5 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{bot.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {bot.host}:{bot.port}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge status={bot.status} />
                        <span className={`text-[11px] ${canCommand ? 'text-emerald-300' : 'text-slate-500'}`}>
                          {canCommand ? (language === 'id' ? 'Siap' : 'Ready') : (language === 'id' ? 'Dilewati' : 'Skipped')}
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
