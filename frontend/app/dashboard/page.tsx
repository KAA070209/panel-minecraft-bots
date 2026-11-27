'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot as BotIcon,
  Clock3,
  Play,
  Plus,
  RotateCcw,
  Server,
  Square,
  TerminalSquare,
  WifiOff
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { controlBot } from '@/lib/botActions';
import type { Bot, BotStatus, DashboardStats } from '@/lib/types';
import { formatDate, formatDuration } from '@/lib/utils';
import {
  Button,
  Card,
  DashboardHeader,
  EmptyState,
  PageLoader,
  StatCard,
  StatusBadge
} from '@/components/ui';

export default function DashboardHomePage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [bots, setBots] = useState<Bot[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [statsData, botsData] = await Promise.all([
        apiFetch<DashboardStats>('/api/stats'),
        apiFetch<{ bots: Bot[] }>('/api/bots')
      ]);
      setStats(statsData);
      setBots(botsData.bots);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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

  if (!stats) return <PageLoader label="Memuat dashboard..." error={error} />;

  const online = bots.filter((bot) => bot.status === 'ONLINE').length;

  return (
    <div className="space-y-7">
      <DashboardHeader
        title="Dashboard"
        subtitle="Ringkasan aktivitas bot Minecraft Anda hari ini."
        actions={
          <>
            <Link href="/dashboard/servers">
              <Button variant="outline" icon={<Server className="h-4 w-4" />}>Server</Button>
            </Link>
            <Link href="/dashboard/bots/create">
              <Button icon={<Plus className="h-4 w-4" />}>Buat bot baru</Button>
            </Link>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total bot" value={stats.totalBots} icon={BotIcon} tone="sky" />
        <StatCard label="Bot aktif" value={stats.activeBots} icon={Activity} tone="emerald" hint={`${online} sedang online`} />
        <StatCard label="Bot offline" value={stats.offlineBots} icon={WifiOff} tone="amber" />
        <StatCard label="Total uptime" value={formatDuration(stats.totalUptimeMs)} icon={Clock3} tone="brand" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-semibold text-white">Bot terbaru</h2>
              <p className="mt-1 text-xs text-slate-500">5 bot yang terakhir dibuat atau diperbarui.</p>
            </div>
            <Link href="/dashboard/bots" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-300 hover:text-brand-200">
              Lihat semua <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {bots.length === 0 ? (
            <EmptyState
              title="Belum ada bot"
              description="Buat bot pertama Anda untuk mulai memantau aktivitas Minecraft."
              action={
                <Link href="/dashboard/bots/create">
                  <Button icon={<Plus className="h-4 w-4" />}>Buat bot</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-white/5">
              {bots.slice(0, 5).map((bot) => (
                <div key={bot.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium text-white">{bot.name}</p>
                      <StatusBadge status={bot.status as BotStatus} />
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {bot.serverName || `${bot.host}:${bot.port}`} · {bot.username} · {formatDate(bot.updatedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/dashboard/bots/${bot.id}/console`}>
                      <Button variant="outline" size="sm" icon={<TerminalSquare className="h-3.5 w-3.5" />}>Konsol</Button>
                    </Link>
                    {bot.status === 'ONLINE' ? (
                      <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'stop')} icon={<Square className="h-3.5 w-3.5" />}>Stop</Button>
                    ) : (
                      <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'start')} icon={<Play className="h-3.5 w-3.5" />}>Start</Button>
                    )}
                    <Button variant="outline" size="sm" loading={busyId === bot.id} onClick={() => void act(bot.id, 'restart')} icon={<RotateCcw className="h-3.5 w-3.5" />}>Restart</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold text-white">Mulai cepat</h2>
          <p className="mt-1 text-xs text-slate-500">Langkah singkat untuk menjalankan bot pertama Anda.</p>
          <div className="mt-5 space-y-3">
            {[
              { step: '1', title: 'Simpan server', description: 'Tambahkan host dan port server Minecraft.', href: '/dashboard/servers' },
              { step: '2', title: 'Buat bot', description: 'Pilih server dan beri nama bot Anda.', href: '/dashboard/bots/create' },
              { step: '3', title: 'Jalankan & pantau', description: 'Tekan start lalu buka konsol live.', href: '/dashboard/bots' }
            ].map((item) => (
              <Link
                key={item.step}
                href={item.href}
                className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 transition hover:border-brand-400/30 hover:bg-brand-500/5"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-500/15 text-xs font-semibold text-brand-300">{item.step}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                </div>
              </Link>
            ))}
          </div>
          <div className="mt-5 rounded-xl border border-amber-400/20 bg-amber-500/5 p-4">
            <p className="text-xs font-semibold text-amber-300">Catatan penting</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Worker saat ini hanya mendukung akun Minecraft mode offline. Pastikan server Anda mengizinkan login offline.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
