'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bot as BotIcon,
  Clock3,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  TerminalSquare,
  Trash2
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { controlBot } from '@/lib/botActions';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { useNow } from '@/lib/useNow';
import type { Bot } from '@/lib/types';
import { formatDuration } from '@/lib/utils';
import {
  Button,
  Card,
  DashboardHeader,
  EmptyState,
  Modal,
  PageLoader,
  StatusBadge
} from '@/components/ui';

export default function BotsPage() {
  const { language } = useLanguage();
  const [bots, setBots] = useState<Bot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Bot | null>(null);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const now = useNow(5000);

  const load = useCallback(async (silent = false) => {
    try {
      const data = await apiFetch<{ bots: Bot[] }>('/api/bots');
      setBots((prev) => {
        // Avoid re-render if nothing meaningful changed
        if (prev.length === data.bots.length) {
          const same = prev.every((p, i) => {
            const n = data.bots[i];
            return p.id === n.id && p.status === n.status && p.uptimeMs === n.uptimeMs && p.startedAt === n.startedAt && p.statusDetail?.error === n.statusDetail?.error;
          });
          if (same) return prev;
        }
        return data.bots;
      });
      setFetchedAt(Date.now());
      setLoaded(true);
      if (!silent) setError('');
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : t('Gagal memuat daftar bot.', language));
    }
  }, [language]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => void load(true), 30000);
    return () => window.clearInterval(id);
  }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return bots;
    return bots.filter((bot) =>
      [bot.name, bot.username, bot.host, bot.serverName || ''].some((value) => value.toLowerCase().includes(needle))
    );
  }, [bots, query]);

  const act = async (id: string, action: 'start' | 'stop' | 'restart') => {
    setBusyId(id);
    setError('');
    try {
      await controlBot(id, action);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Gagal ${action} bot.`);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError('');
    try {
      await apiFetch(`/api/bots/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal menghapus bot.', language));
    } finally {
      setBusyId(null);
    }
  };

  if (!loaded && !error) return <PageLoader label={t('Memuat bot...', language)} />;

  const elapsed = Math.max(0, now - fetchedAt);

  return (
    <div className="space-y-7">
      <DashboardHeader
        title={t('Bot Saya', language)}
        subtitle={t('Kelola semua bot Minecraft yang Anda miliki.', language)}
        actions={
          <>
            <Link href="/dashboard/bots/console">
              <Button variant="outline" icon={<TerminalSquare className="h-4 w-4" />}>
                {language === 'id' ? 'Kontrol Semua Bot' : 'Control All Bots'}
              </Button>
            </Link>
            <Link href="/dashboard/bots/create">
              <Button icon={<Plus className="h-4 w-4" />}>{t('Buat bot baru', language)}</Button>
            </Link>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}

      <div className="flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('Cari nama, username, atau host...', language)}
            className="w-full rounded-xl border border-white/10 bg-ink-900/70 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-600 outline-none transition focus:border-brand-400/60 focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
        <span className="text-xs text-slate-500">{filtered.length} bot</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={query ? t('Tidak ada bot yang cocok', language) : t('Belum ada bot', language)}
          description={query ? t('Coba kata kunci lain.', language) : t('Buat bot pertama Anda untuk mulai mengontrol Minecraft.', language)}
          action={
            !query ? (
              <Link href="/dashboard/bots/create">
                <Button icon={<Plus className="h-4 w-4" />}>{t('Buat bot', language)}</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3 stagger-in">
          {filtered.map((bot) => {
            const liveUptime = bot.uptimeMs + (bot.status === 'ONLINE' ? elapsed : 0);
            return (
            <Card key={bot.id} className="smooth-card flex min-w-0 flex-col p-5">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/20">
                    <BotIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{bot.name}</p>
                    <p className="truncate text-xs text-slate-500">{bot.serverName || `${bot.host}:${bot.port}`}</p>
                  </div>
                </div>
                <StatusBadge status={bot.status} />
              </div>

              <dl className="mt-5 grid min-w-0 grid-cols-2 gap-3 text-xs">
                <div className="min-w-0">
                  <dt className="text-slate-500">Username</dt>
                  <dd className="mt-1 truncate font-medium text-slate-300">{bot.username}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-500">{t('Versi MC', language)}</dt>
                  <dd className="mt-1 font-medium text-slate-300">{bot.minecraftVersion}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-500">{t('Edisi', language)}</dt>
                  <dd className="mt-1 font-medium text-slate-300">{t(bot.edition === 'bedrock' ? 'Bedrock' : 'Java', language)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-500">Uptime</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 font-medium tabular-nums text-slate-300"><Clock3 className="h-3 w-3 text-slate-500" /> {formatDuration(liveUptime)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-slate-500">Auth</dt>
                  <dd className="mt-1 font-medium text-slate-300">{bot.authMode}</dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-white/5 pt-4">
                <Link href={`/dashboard/bots/${bot.id}/console`}>
                  <Button variant="outline" size="sm" icon={<TerminalSquare className="h-3.5 w-3.5" />}>{t('Konsol', language)}</Button>
                </Link>
                <Link href={`/dashboard/bots/${bot.id}`}>
                  <Button variant="outline" size="sm" icon={<Pencil className="h-3.5 w-3.5" />}>{t('Detail', language)}</Button>
                </Link>
                {bot.status === 'ONLINE' ? (
                  <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'stop')} icon={<Square className="h-3.5 w-3.5" />}>Stop</Button>
                ) : (
                  <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'start')} icon={<Play className="h-3.5 w-3.5" />}>Start</Button>
                )}
                <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'restart')} icon={<RotateCcw className="h-3.5 w-3.5" />}>Restart</Button>
                <Button variant="danger" size="sm" className="ml-auto" onClick={() => setDeleteTarget(bot)} icon={<Trash2 className="h-3.5 w-3.5" />}>{t('Hapus', language)}</Button>
              </div>
            </Card>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={t('Hapus bot?', language)}>
        <p className="text-sm leading-relaxed text-slate-400">
          {language === 'id' ? (
            <>Bot <span className="font-medium text-white">{deleteTarget?.name}</span> akan dimatikan dan dihapus beserta lognya. Tindakan ini tidak bisa dibatalkan.</>
          ) : (
            <>Bot <span className="font-medium text-white">{deleteTarget?.name}</span> will be stopped and deleted along with its logs. This action cannot be undone.</>
          )}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>{t('Batal', language)}</Button>
          <Button variant="danger" loading={busyId === deleteTarget?.id} onClick={() => void remove()}>{t('Ya, hapus', language)}</Button>
        </div>
      </Modal>
    </div>
  );
}
