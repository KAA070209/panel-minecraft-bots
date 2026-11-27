'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bot, Info, Plus, Save, Server } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { AuthMode, Bot as BotType, MinecraftServer } from '@/lib/types';
import { Button, Card, DashboardHeader, Field, Input, Select } from '@/components/ui';

const VERSIONS = ['1.21.4', '1.21.1', '1.21', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5', '1.12.2'];

export default function CreateBotPage() {
  const router = useRouter();
  const [servers, setServers] = useState<MinecraftServer[]>([]);
  const [name, setName] = useState('');
  const [serverId, setServerId] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('25565');
  const [minecraftVersion, setMinecraftVersion] = useState('1.21.1');
  const [authMode, setAuthMode] = useState<AuthMode>('offline');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadServers = useCallback(async () => {
    try {
      const data = await apiFetch<{ servers: MinecraftServer[] }>('/api/servers');
      setServers(data.servers);
    } catch {
      // halaman tetap bisa dipakai dengan input manual
    }
  }, []);

  useEffect(() => {
    void loadServers();
  }, [loadServers]);

  const chooseServer = (value: string) => {
    setServerId(value);
    const selected = servers.find((server) => server.id === value);
    if (selected) {
      setHost(selected.host);
      setPort(String(selected.port));
      setMinecraftVersion(selected.minecraftVersion);
    }
  };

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
        minecraftVersion,
        authMode,
        username: username || undefined,
        password: password || undefined
      };
      const data = await apiFetch<{ bot: BotType }>('/api/bots', { method: 'POST', body });
      router.push(`/dashboard/bots/${data.bot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat bot.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-7">
      <DashboardHeader
        title="Buat Bot Baru"
        subtitle="Isi detail bot Minecraft yang ingin Anda jalankan."
        actions={
          <Link href="/dashboard/bots">
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>Kembali</Button>
          </Link>
        }
      />

      <form onSubmit={(event) => void submit(event)} className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><Bot className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">Informasi bot</h2>
              <p className="text-xs text-slate-500">Nama dan identitas bot di server.</p>
            </div>
          </div>

          <div className="mt-6 space-y-5">
            {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}
            <Field label="Nama bot" hint="Minimal 2 karakter, maksimal 40 karakter.">
              <Input required minLength={2} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: AFK Farmer" />
            </Field>

            <Field label="Server tersimpan" hint="Opsional. Memilih server akan mengisi host, port, dan versi otomatis.">
              <Select value={serverId} onChange={(event) => chooseServer(event.target.value)}>
                <option value="">Input manual</option>
                {servers.map((server) => (
                  <option key={server.id} value={server.id}>{server.name} — {server.host}:{server.port}</option>
                ))}
              </Select>
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Host server">
                <Input required value={host} onChange={(event) => setHost(event.target.value)} placeholder="mc.example.com" disabled={Boolean(serverId)} />
              </Field>
              <Field label="Port">
                <Input required type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} disabled={Boolean(serverId)} />
              </Field>
            </div>

            <Field label="Versi Minecraft">
              <Select value={minecraftVersion} onChange={(event) => setMinecraftVersion(event.target.value)} disabled={Boolean(serverId)}>
                {VERSIONS.map((version) => <option key={version} value={version}>{version}</option>)}
              </Select>
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Mode login">
                <Select value={authMode} onChange={(event) => setAuthMode(event.target.value as AuthMode)}>
                  <option value="offline">Offline (didukung)</option>
                  <option value="microsoft">Microsoft (belum didukung)</option>
                </Select>
              </Field>
              <Field label="Username bot" hint="3-16 karakter: huruf, angka, underscore.">
                <Input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="AFK_Bot" />
              </Field>
            </div>

            <Field label="Password (opsional)">
              <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Kosongkan jika tidak perlu" />
            </Field>
          </div>

          <div className="mt-7 flex flex-wrap justify-end gap-2 border-t border-white/5 pt-5">
            <Link href="/dashboard/bots">
              <Button type="button" variant="outline">Batal</Button>
            </Link>
            <Button type="submit" loading={submitting} icon={<Save className="h-4 w-4" />}>Buat bot</Button>
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="font-semibold text-white">Ringkasan</h3>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Nama</dt><dd className="text-right text-slate-300">{name || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Server</dt><dd className="text-right text-slate-300">{servers.find((server) => server.id === serverId)?.name || host || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Alamat</dt><dd className="text-right text-slate-300">{serverId ? `${host}:${port}` : host ? `${host}:${port}` : '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Versi</dt><dd className="text-right text-slate-300">{minecraftVersion}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Username</dt><dd className="text-right text-slate-300">{username || 'otomatis'}</dd></div>
            </dl>
          </Card>

          <Card className="border-sky-400/20 bg-sky-500/5 p-5">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <div>
                <p className="text-sm font-medium text-sky-200">Kompatibilitas worker</p>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Panel menjalankan <code className="rounded bg-black/30 px-1 py-0.5 font-mono">mc-afk-bot</code> dalam mode offline. Bot dengan login Microsoft disimpan tetapi tidak bisa dinyalakan.
                </p>
              </div>
            </div>
          </Card>

          <Link href="/dashboard/servers">
            <Button variant="outline" className="w-full" icon={<Server className="h-4 w-4" />}>
              Kelola server tersimpan <Plus className="ml-auto h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
