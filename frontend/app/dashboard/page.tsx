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
import { LiveDuration } from '@/components/Live';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { useNow } from '@/lib/useNow';
import type { Bot, BotStatus, DashboardStats } from '@/lib/types';
import { formatDate } from '@/lib/utils';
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
  const { language } = useLanguage();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [bots, setBots] = useState<Bot[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const now = useNow(1000);

  const load = useCallback(async (silent = false) => {
    try {
      const [statsData, botsData] = await Promise.all([
        apiFetch<DashboardStats>('/api/stats'),
        apiFetch<{ bots: Bot[] }>('/api/bots')
      ]);
      setStats(statsData);
      setBots(botsData.bots);
      setFetchedAt(Date.now());
      if (!silent) setError('');
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : t('Gagal memuat dashboard.', language));
    }
  }, [language]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => void load(true), 15000);
    return () => window.clearInterval(id);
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

  if (!stats) return <PageLoader label={t('Memuat dashboard...', language)} error={error} />;

  const elapsed = Math.max(0, now - fetchedAt);
  const online = bots.filter((bot) => bot.status === 'ONLINE').length;
  const liveTotalUptime = bots.length
    ? bots.reduce((sum, bot) => sum + bot.uptimeMs + (bot.status === 'ONLINE' ? elapsed : 0), 0)
    : stats.totalUptimeMs + stats.activeBots * elapsed;

  return (
    <div className="space-y-7">
      <DashboardHeader
        title="Dashboard"
        subtitle={t('Ringkasan aktivitas bot Minecraft Anda hari ini.', language)}
        actions={
          <>
            <Link href="/dashboard/servers">
              <Button variant="outline" icon={<Server className="h-4 w-4" />}>{t('Server', language)}</Button>
            </Link>
            <Link href="/dashboard/bots/create">
              <Button icon={<Plus className="h-4 w-4" />}>{t('Buat bot baru', language)}</Button>
            </Link>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 stagger-in">
        <StatCard label={t('Total bot', language)} value={stats.totalBots} icon={BotIcon} tone="sky" />
        <StatCard label={t('Bot aktif', language)} value={stats.activeBots} icon={Activity} tone="emerald" hint={t('sedang online', language, { count: online })} />
        <StatCard label={t('Bot offline', language)} value={stats.offlineBots} icon={WifiOff} tone="amber" />
        <StatCard label={t('Total uptime', language)} value={<LiveDuration ms={liveTotalUptime} />} icon={Clock3} tone="brand" />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-semibold text-white">{t('Bot terbaru', language)}</h2>
              <p className="mt-1 text-xs text-slate-500">{t('5 bot yang terakhir dibuat atau diperbarui.', language)}</p>
            </div>
            <Link href="/dashboard/bots" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-300 hover:text-brand-200">
              {t('Lihat semua', language)} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {bots.length === 0 ? (
            <EmptyState
              title={t('Belum ada bot', language)}
              description={t('Buat bot pertama Anda untuk mulai memantau aktivitas Minecraft.', language)}
              action={
                <Link href="/dashboard/bots/create">
                  <Button icon={<Plus className="h-4 w-4" />}>{t('Buat bot', language)}</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-white/5 stagger-in">
              {bots.slice(0, 5).map((bot) => (
                <div key={bot.id} className="flex flex-col gap-3 px-5 py-4 transition-colors duration-200 hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium text-white">{bot.name}</p>
                      <StatusBadge status={bot.status as BotStatus} />
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {bot.serverName || `${bot.host}:${bot.port}`} · {bot.username} · {formatDate(bot.updatedAt, language)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/dashboard/bots/${bot.id}/console`}>
                      <Button variant="outline" size="sm" icon={<TerminalSquare className="h-3.5 w-3.5" />}>{t('Konsol', language)}</Button>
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
          <h2 className="font-semibold text-white">{t('Mulai cepat', language)}</h2>
          <p className="mt-1 text-xs text-slate-500">{t('Langkah singkat untuk menjalankan bot pertama Anda.', language)}</p>
          <div className="mt-5 space-y-3 stagger-in">
            {[
              { step: '1', title: t('Simpan server', language), description: t('Tambahkan host dan port server Minecraft.', language), href: '/dashboard/servers' },
              { step: '2', title: t('Buat bot', language), description: t('Pilih server dan beri nama bot Anda.', language), href: '/dashboard/bots/create' },
              { step: '3', title: t('Jalankan & pantau', language), description: t('Tekan start lalu buka konsol live.', language), href: '/dashboard/bots' }
            ].map((item) => (
              <Link
                key={item.step}
                href={item.href}
                className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-400/30 hover:bg-brand-500/5"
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
            <p className="text-xs font-semibold text-amber-300">{t('Catatan penting', language)}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {t('Worker saat ini hanya mendukung akun Minecraft mode offline. Pastikan server Anda mengizinkan login offline.', language)}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
