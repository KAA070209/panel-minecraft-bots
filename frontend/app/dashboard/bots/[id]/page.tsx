'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bot as BotIcon,
  Clock3,
  Info,
  Play,
  RotateCcw,
  Save,
  Server,
  Square,
  TerminalSquare,
  Trash2
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { controlBot } from '@/lib/botActions';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { useNow } from '@/lib/useNow';
import type { AuthMode, Bot, BotStatus, MinecraftEdition, MinecraftServer } from '@/lib/types';
import { formatDate, formatDuration } from '@/lib/utils';
import {
  Button,
  Card,
  DashboardHeader,
  Field,
  Input,
  Modal,
  PageLoader,
  Select,
  StatusBadge
} from '@/components/ui';
import { useBotEvents } from '@/components/useBotEvents';

export default function BotDetailPage() {
  const params = useParams();
  const id = String(params.id || '');
  const router = useRouter();
  const { language } = useLanguage();
  const [bot, setBot] = useState<Bot | null>(null);
  const [servers, setServers] = useState<MinecraftServer[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [liveStatus, setLiveStatus] = useState<BotStatus | null>(null);
  const [fetchedAt, setFetchedAt] = useState(() => Date.now());
  const now = useNow(1000);

  const load = useCallback(async () => {
    try {
      const [botData, serverData] = await Promise.all([
        apiFetch<{ bot: Bot }>(`/api/bots/${id}`),
        apiFetch<{ servers: MinecraftServer[] }>('/api/servers')
      ]);
      setBot(botData.bot);
      setServers(serverData.servers);
      setFetchedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal memuat bot.', language));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useBotEvents({
    onStatus: (event) => {
      if (event.botId === id) {
        setLiveStatus(event.status);
        setBot((current) => {
          if (!current) return current;
          const next = { ...current, status: event.status };
          if (event.detail) next.statusDetail = { ...current.statusDetail, ...event.detail };
          if (event.status === 'ONLINE' && !current.startedAt) next.startedAt = new Date().toISOString();
          return next;
        });
      }
    }
  });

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

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!bot) return;
    setBusy(true);
    setError('');
    try {
      const body = {
        name: bot.name,
        edition: bot.serverId ? undefined : bot.edition,
        authMode: bot.authMode,
        username: bot.username,
        host: bot.serverId ? undefined : bot.host,
        port: bot.serverId ? undefined : bot.port,
        minecraftVersion: bot.serverId ? undefined : bot.minecraftVersion
      };
      await apiFetch(`/api/bots/${id}`, { method: 'PATCH', body });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal menyimpan perubahan.', language));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/bots/${id}`, { method: 'DELETE' });
      router.push('/dashboard/bots');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal menghapus bot.', language));
      setBusy(false);
    }
  };

  if (!bot) return <PageLoader label={t('Memuat detail bot...', language)} error={error} />;

  const status = liveStatus || bot.status;
  const elapsed = Math.max(0, now - fetchedAt);
  const liveUptime = bot.uptimeMs + (status === 'ONLINE' ? elapsed : 0);
  const detailEntries = Object.entries(bot.statusDetail || {}).filter(([, value]) => value !== undefined && value !== null);

  return (
    <div className="space-y-7">
      <DashboardHeader
        title={bot.name}
        subtitle={`${bot.serverName || `${bot.host}:${bot.port}`} · ${t('dibuat {date}', language, { date: formatDate(bot.createdAt, language) })}`}
        actions={
          <>
            <Link href="/dashboard/bots">
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>{t('Kembali', language)}</Button>
            </Link>
            <Link href={`/dashboard/bots/${id}/console`}>
              <Button variant="outline" icon={<TerminalSquare className="h-4 w-4" />}>{t('Buka konsol', language)}</Button>
            </Link>
            <span><StatusBadge status={status as BotStatus} /></span>
          </>
        }
      />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 stagger-in">
        {[
          { label: 'Username', value: bot.username },
          { label: t('Edisi / Versi', language), value: `${t(bot.edition === 'bedrock' ? 'Bedrock' : 'Java', language)} · ${bot.minecraftVersion}` },
          { label: t('Total uptime', language), value: formatDuration(liveUptime) },
          { label: t('PID proses', language), value: bot.pid ? String(bot.pid) : '—' }
        ].map((item) => (
          <Card key={item.label} className="smooth-card p-5">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className="mt-2 truncate text-lg font-semibold tabular-nums text-white">{item.value}</p>
          </Card>
        ))}
      </div>

      <Card className="smooth-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-white">{t('Kontrol bot', language)}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {bot.startedAt ? t('Terakhir dijalankan {date}', language, { date: formatDate(bot.startedAt, language) }) : t('Bot belum pernah dijalankan.', language)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status === 'ONLINE' ? (
            <Button variant="outline" loading={busy} onClick={() => void act('stop')} icon={<Square className="h-4 w-4" />}>Stop</Button>
          ) : (
            <Button loading={busy} onClick={() => void act('start')} icon={<Play className="h-4 w-4" />}>Start</Button>
          )}
          <Button variant="outline" loading={busy} onClick={() => void act('restart')} icon={<RotateCcw className="h-4 w-4" />}>Restart</Button>
          <Button variant="danger" onClick={() => setConfirmDelete(true)} icon={<Trash2 className="h-4 w-4" />}>{t('Hapus', language)}</Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="smooth-card p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><BotIcon className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">{t('Edit konfigurasi', language)}</h2>
              <p className="text-xs text-slate-500">{t('Perubahan berlaku saat bot dijalankan ulang.', language)}</p>
            </div>
          </div>
          <form onSubmit={(event) => void save(event)} className="mt-6 space-y-5">
            <Field label={t('Nama bot', language)}>
              <Input value={bot.name} onChange={(event) => setBot({ ...bot, name: event.target.value })} required minLength={2} />
            </Field>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label={t('Mode login', language)}>
                <Select value={bot.authMode} onChange={(event) => setBot({ ...bot, authMode: event.target.value as AuthMode })}>
                  <option value="offline">Offline</option>
                  <option value="microsoft">Microsoft</option>
                </Select>
              </Field>
              <Field label="Username">
                <Input value={bot.username} onChange={(event) => setBot({ ...bot, username: event.target.value })} />
              </Field>
              <Field label={t('Edisi Minecraft', language)}>
                <Select
                  value={bot.edition}
                  disabled={Boolean(bot.serverId)}
                  onChange={(event) => setBot({ ...bot, edition: event.target.value as MinecraftEdition })}
                >
                  <option value="java">{t('Java', language)}</option>
                  <option value="bedrock">{t('Bedrock', language)}</option>
                </Select>
              </Field>
            </div>
            {bot.serverId ? (
              <div className="rounded-xl border border-sky-400/20 bg-sky-500/5 px-4 py-3 text-xs text-sky-200">
                {t('Bot ini memakai server tersimpan {name}. Ubah alamat melalui menu Server.', language, { name: bot.serverName || '—' })}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <Field label="Host"><Input value={bot.host} onChange={(event) => setBot({ ...bot, host: event.target.value })} /></Field>
                <Field label="Port"><Input type="number" value={bot.port} onChange={(event) => setBot({ ...bot, port: Number(event.target.value) })} /></Field>
                <Field label={t('Versi', language)}><Input value={bot.minecraftVersion} onChange={(event) => setBot({ ...bot, minecraftVersion: event.target.value })} /></Field>
              </div>
            )}
            <div className="flex justify-end border-t border-white/5 pt-5">
              <Button type="submit" loading={busy} icon={<Save className="h-4 w-4" />}>{t('Simpan perubahan', language)}</Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="smooth-card p-5">
            <h2 className="font-semibold text-white">{t('Status langsung', language)}</h2>
            <p className="mt-1 text-xs text-slate-500">{t('Diperbarui dari worker melalui WebSocket.', language)}</p>
            <dl className="mt-4 space-y-2.5 text-sm">
              {detailEntries.length === 0 ? (
                <p className="text-xs text-slate-500">{t('Belum ada detail status. Jalankan bot untuk mengisi data.', language)}</p>
              ) : (
                detailEntries.map(([key, value]) => (
                  <div key={key} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.02] px-3 py-2 transition-colors duration-300">
                    <dt className="text-xs capitalize text-slate-500">{key.replace(/([A-Z])/g, ' $1')}</dt>
                    <dd className="max-w-[60%] truncate text-right text-xs font-medium tabular-nums text-slate-300 transition-all duration-300">{String(value)}</dd>
                  </div>
                ))
              )}
            </dl>
          </Card>

          <Card className="smooth-card p-5">
            <h2 className="font-semibold text-white">{t('Informasi', language)}</h2>
            <ul className="mt-4 space-y-3 text-xs text-slate-400">
              <li className="flex items-center gap-2"><Clock3 className="h-3.5 w-3.5 text-slate-500" /> {t('Dibuat {date}', language, { date: formatDate(bot.createdAt, language) })}</li>
              <li className="flex items-center gap-2"><Server className="h-3.5 w-3.5 text-slate-500" /> {bot.serverName || `${bot.host}:${bot.port}`}</li>
              <li className="flex items-center gap-2"><Info className="h-3.5 w-3.5 text-slate-500" /> {t('Mode {mode}', language, { mode: bot.authMode })}</li>
            </ul>
          </Card>
        </div>
      </div>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('Hapus bot ini?', language)}>
        <p className="text-sm leading-relaxed text-slate-400">
          {language === 'id' ? (
            <>Bot <span className="font-medium text-white">{bot.name}</span> akan dimatikan dan dihapus beserta seluruh lognya.</>
          ) : (
            <>Bot <span className="font-medium text-white">{bot.name}</span> will be stopped and deleted along with all its logs.</>
          )}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDelete(false)}>{t('Batal', language)}</Button>
          <Button variant="danger" loading={busy} onClick={() => void remove()}>{t('Ya, hapus', language)}</Button>
        </div>
      </Modal>
    </div>
  );
}
