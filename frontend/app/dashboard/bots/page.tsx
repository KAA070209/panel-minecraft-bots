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
  const [bots, setBots] = useState<Bot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Bot | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ bots: Bot[] }>('/api/bots');
      setBots(data.bots);
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar bot.');
    }
  }, []);

  useEffect(() => {
    void load();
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
      setError(err instanceof Error ? err.message : 'Gagal menghapus bot.');
    } finally {
      setBusyId(null);
    }
  };

  if (!loaded && !error) return <PageLoader label="Memuat bot..." />;

  return (
    <div className="space-y-7">
      <DashboardHeader
        title="Bot Saya"
        subtitle="Kelola semua bot Minecraft yang Anda miliki."
        actions={
          <Link href="/dashboard/bots/create">
            <Button icon={<Plus className="h-4 w-4" />}>Buat bot baru</Button>
          </Link>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}

      <div className="flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama, username, atau host..."
            className="w-full rounded-xl border border-white/10 bg-ink-900/70 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-600 outline-none transition focus:border-brand-400/60 focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
        <span className="text-xs text-slate-500">{filtered.length} bot</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={query ? 'Tidak ada bot yang cocok' : 'Belum ada bot'}
          description={query ? 'Coba kata kunci lain.' : 'Buat bot pertama Anda untuk mulai mengontrol Minecraft.'}
          action={
            !query ? (
              <Link href="/dashboard/bots/create">
                <Button icon={<Plus className="h-4 w-4" />}>Buat bot</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((bot) => (
            <Card key={bot.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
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

              <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Username</dt>
                  <dd className="mt-1 truncate font-medium text-slate-300">{bot.username}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Versi MC</dt>
                  <dd className="mt-1 font-medium text-slate-300">{bot.minecraftVersion}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Uptime</dt>
                  <dd className="mt-1 inline-flex items-center gap-1.5 font-medium text-slate-300"><Clock3 className="h-3 w-3 text-slate-500" /> {formatDuration(bot.uptimeMs)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Auth</dt>
                  <dd className="mt-1 font-medium text-slate-300">{bot.authMode}</dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-white/5 pt-4">
                <Link href={`/dashboard/bots/${bot.id}/console`}>
                  <Button variant="outline" size="sm" icon={<TerminalSquare className="h-3.5 w-3.5" />}>Konsol</Button>
                </Link>
                <Link href={`/dashboard/bots/${bot.id}`}>
                  <Button variant="outline" size="sm" icon={<Pencil className="h-3.5 w-3.5" />}>Detail</Button>
                </Link>
                {bot.status === 'ONLINE' ? (
                  <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'stop')} icon={<Square className="h-3.5 w-3.5" />}>Stop</Button>
                ) : (
                  <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'start')} icon={<Play className="h-3.5 w-3.5" />}>Start</Button>
                )}
                <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'restart')} icon={<RotateCcw className="h-3.5 w-3.5" />}>Restart</Button>
                <Button variant="danger" size="sm" className="ml-auto" onClick={() => setDeleteTarget(bot)} icon={<Trash2 className="h-3.5 w-3.5" />}>Hapus</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Hapus bot?">
        <p className="text-sm leading-relaxed text-slate-400">
          Bot <span className="font-medium text-white">{deleteTarget?.name}</span> akan dimatikan dan dihapus beserta lognya. Tindakan ini tidak bisa dibatalkan.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
          <Button variant="danger" loading={busyId === deleteTarget?.id} onClick={() => void remove()}>Ya, hapus</Button>
        </div>
      </Modal>
    </div>
  );
}
