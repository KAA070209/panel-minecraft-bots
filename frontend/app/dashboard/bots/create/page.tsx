'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bot, Info, Plus, Save, Server } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { versionsForEdition } from '@/lib/minecraftVersions';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import type { AuthMode, Bot as BotType, DashboardStats, MinecraftEdition, MinecraftServer } from '@/lib/types';
import { Button, Card, DashboardHeader, Field, Input, Select } from '@/components/ui';

export default function CreateBotPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { language } = useLanguage();
  const [servers, setServers] = useState<MinecraftServer[]>([]);
  const [botCount, setBotCount] = useState(0);
  const [name, setName] = useState('');
  const [serverId, setServerId] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('25565');
  const [edition, setEdition] = useState<MinecraftEdition>('java');
  const [minecraftVersion, setMinecraftVersion] = useState('1.21.1');
  const [authMode, setAuthMode] = useState<AuthMode>('offline');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadServers = useCallback(async () => {
    try {
      const [serversData, stats] = await Promise.all([
        apiFetch<{ servers: MinecraftServer[] }>('/api/servers'),
        apiFetch<DashboardStats>('/api/stats')
      ]);
      setServers(serversData.servers);
      setBotCount(stats.totalBots);
    } catch {
      // halaman tetap bisa dipakai dengan input manual
    }
  }, []);

  useEffect(() => {
    void loadServers();
  }, [loadServers]);

  const chooseEdition = (value: MinecraftEdition) => {
    if (value === edition) return;
    setEdition(value);
    if (!serverId) {
      setPort(value === 'bedrock' ? '19132' : '25565');
      setMinecraftVersion(value === 'bedrock' ? '1.21.130' : '1.21.1');
    }
    if (value === 'bedrock') {
      setAuthMode('microsoft');
    }
  };

  const chooseServer = (value: string) => {
    setServerId(value);
    const selected = servers.find((server) => server.id === value);
    if (selected) {
      setHost(selected.host);
      setPort(String(selected.port));
      setEdition(selected.edition);
      setMinecraftVersion(selected.minecraftVersion);
    }
  };

  const quotaFull = Boolean(user && botCount >= user.botLimit);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const body = {
        name,
        serverId: serverId || null,
        host: serverId ? undefined : host,
        port: Number(port),
        edition: serverId ? undefined : edition,
        minecraftVersion,
        authMode,
        username: username || undefined,
        password
      };
      const data = await apiFetch<{ bot: BotType }>('/api/bots', { method: 'POST', body });
      router.push(`/dashboard/bots/${data.bot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal membuat bot.', language));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-7">
      <DashboardHeader
        title={t('Buat Bot Baru', language)}
        subtitle={t('Isi detail bot Minecraft yang ingin Anda jalankan.', language)}
        actions={
          <Link href="/dashboard/bots">
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>{t('Kembali', language)}</Button>
          </Link>
        }
      />

      <form onSubmit={(event) => void submit(event)} className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr] stagger-in">
        <Card className="smooth-card p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><Bot className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">{t('Informasi bot', language)}</h2>
              <p className="text-xs text-slate-500">{t('Nama dan identitas bot di server.', language)}</p>
            </div>
          </div>

          <div className="mt-6 space-y-5">
            {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}
            {quotaFull ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 animate-fade-in">
                {t('Kuota bot habis ({count}/{limit}). Hapus bot lama atau', language, { count: botCount, limit: user?.botLimit ?? 0 })}{' '}
                <Link href="/dashboard/plans" className="font-semibold underline underline-offset-2">{t('pilih paket lebih besar', language)}</Link>.
              </div>
            ) : null}
            <Field label={t('Nama bot', language)} hint={t('Minimal 2 karakter, maksimal 40 karakter.', language)}>
              <Input required minLength={2} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: AFK Farmer" />
            </Field>

            <Field label={t('Server tersimpan', language)} hint={t('Opsional. Memilih server akan mengisi host, port, dan versi otomatis.', language)}>
              <Select value={serverId} onChange={(event) => chooseServer(event.target.value)}>
                <option value="">{t('Input manual', language)}</option>
                {servers.map((server) => (
                  <option key={server.id} value={server.id}>{server.name} — {server.host}:{server.port}</option>
                ))}
              </Select>
            </Field>

            <Field
              label={t('Edisi Minecraft', language)}
              hint={t('Bedrock masih tahap spike: koneksi, join, dan chat.', language)}
            >
              <Select value={edition} onChange={(event) => chooseEdition(event.target.value as MinecraftEdition)} disabled={Boolean(serverId)}>
                <option value="java">{t('Java', language)}</option>
                <option value="bedrock">{t('Bedrock', language)}</option>
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label={t('Host server', language)}>
                <Input required value={host} onChange={(event) => setHost(event.target.value)} placeholder="mc.example.com" disabled={Boolean(serverId)} />
              </Field>
              <Field label={t('Port', language)}>
                <Input required type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} disabled={Boolean(serverId)} />
              </Field>
            </div>

            <Field label={t('Versi Minecraft', language)}>
              <Select value={minecraftVersion} onChange={(event) => setMinecraftVersion(event.target.value)} disabled={Boolean(serverId)}>
                {versionsForEdition(edition).map((version) => <option key={version} value={version}>{version}</option>)}
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label={t('Mode login', language)}>
                <Select
                  value={edition === 'bedrock' ? 'microsoft' : authMode}
                  onChange={(event) => setAuthMode(event.target.value as AuthMode)}
                  disabled={edition === 'bedrock'}
                >
                  <option value="offline">{t('Offline (didukung)', language)}</option>
                  <option value="microsoft">{edition === 'bedrock' ? t('Microsoft / Xbox (otomatis)', language) : t('Microsoft (Java)', language)}</option>
                </Select>
              </Field>
              <Field label={t('Username bot', language)} hint={t('3-16 karakter: huruf, angka, underscore.', language)}>
                <Input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="AFK_Bot" />
              </Field>
            </div>

            <Field
              label="Password"
              hint={
                edition === 'bedrock' || authMode === 'microsoft'
                  ? t('Tidak diperlukan untuk Microsoft/Xbox.', language)
                  : t('Wajib diisi untuk bot ini.', language)
              }
            >
              <Input
                type="password"
                required={edition !== 'bedrock' && authMode !== 'microsoft'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={edition === 'bedrock' || authMode === 'microsoft' ? t('Opsional (tidak dipakai)', language) : 'Password bot'}
                disabled={edition === 'bedrock'}
              />
            </Field>
          </div>

          <div className="mt-7 flex flex-wrap justify-end gap-2 border-t border-white/5 pt-5">
            <Link href="/dashboard/bots">
              <Button type="button" variant="outline">{t('Batal', language)}</Button>
            </Link>
            <Button type="submit" loading={submitting} disabled={quotaFull} icon={<Save className="h-4 w-4" />}>{t('Buat bot', language)}</Button>
          </div>
        </Card>

        <div className="space-y-5 stagger-in">
          <Card className="smooth-card p-5">
            <h3 className="font-semibold text-white">{t('Ringkasan', language)}</h3>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">{t('Nama', language)}</dt><dd className="min-w-0 break-all text-right text-slate-300">{name || '—'}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">Server</dt><dd className="min-w-0 break-all text-right text-slate-300">{servers.find((server) => server.id === serverId)?.name || host || '—'}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">{t('Edisi', language)}</dt><dd className="min-w-0 break-all text-right text-slate-300">{t(edition === 'bedrock' ? 'Bedrock' : 'Java', language)}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">{t('Alamat', language)}</dt><dd className="min-w-0 break-all text-right text-slate-300">{serverId ? `${host}:${port}` : host ? `${host}:${port}` : '—'}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">{t('Versi', language)}</dt><dd className="min-w-0 break-all text-right text-slate-300">{minecraftVersion}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">Username</dt><dd className="min-w-0 break-all text-right text-slate-300">{username || t('otomatis', language)}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-slate-500">{t('Kuota bot', language)}</dt><dd className="min-w-0 break-all text-right text-slate-300">{botCount}/{user?.botLimit ?? '—'}</dd></div>
            </dl>
          </Card>

          <Card className="smooth-card border-sky-400/20 bg-sky-500/5 p-5">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <div>
                <p className="text-sm font-medium text-sky-200">{t('Kompatibilitas worker', language)}</p>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {t('Panel menjalankan mc-afk-bot dalam mode offline. Bot dengan login Microsoft disimpan tetapi tidak bisa dinyalakan.', language)}{' '}
                  {t('Engine Bedrock baru sebatas spike koneksi/join/chat; fitur AFK otomatis belum tersedia.', language)}
                </p>
              </div>
            </div>
          </Card>

          <Link href="/dashboard/servers">
            <Button variant="outline" className="w-full" icon={<Server className="h-4 w-4" />}>
              {t('Kelola server tersimpan', language)} <Plus className="ml-auto h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
