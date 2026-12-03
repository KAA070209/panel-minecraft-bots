'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Mail, Save, ShieldCheck, UserRound, Zap } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { useNow } from '@/lib/useNow';
import type { DashboardStats, User } from '@/lib/types';
import { formatDate, formatDuration } from '@/lib/utils';
import { Button, Card, DashboardHeader, Field, Input, PageLoader, Select, Textarea } from '@/components/ui';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const { language } = useLanguage();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [allowedIpsText, setAllowedIpsText] = useState((user?.allowedIps || []).join('\n'));
  const [proxyEnabled, setProxyEnabled] = useState(user?.proxyEnabled || false);
  const [proxyType, setProxyType] = useState<'socks4' | 'socks5'>(user?.proxyType || 'socks5');
  const [proxyHost, setProxyHost] = useState(user?.proxyHost || '');
  const [proxyPort, setProxyPort] = useState(user?.proxyPort ? String(user.proxyPort) : '');
  const [proxyUsername, setProxyUsername] = useState(user?.proxyUsername || '');
  const [proxyPassword, setProxyPassword] = useState('');
  const [clearProxyPassword, setClearProxyPassword] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    setAllowedIpsText((user.allowedIps || []).join('\n'));
    setProxyEnabled(user.proxyEnabled || false);
    setProxyType(user.proxyType || 'socks5');
    setProxyHost(user.proxyHost || '');
    setProxyPort(user.proxyPort ? String(user.proxyPort) : '');
    setProxyUsername(user.proxyUsername || '');
    setProxyPassword('');
    setClearProxyPassword(false);
  }, [user?.id]);
  const [statsFetchedAt, setStatsFetchedAt] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const now = useNow(1000);

  useEffect(() => {
    let active = true;
    const load = () => {
      apiFetch<DashboardStats>('/api/stats')
        .then((data) => {
          if (active) {
            setStats(data);
            setStatsFetchedAt(Date.now());
          }
        })
        .catch(() => {
          // statistik opsional
        });
    };
    load();
    const id = window.setInterval(load, 30000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  if (!user) return <PageLoader label={t('Memuat profil...', language)} />;

  const fillMyIp = async () => {
    try {
      const data = await apiFetch<{ ip: string }>('/api/auth/ip');
      const ip = String(data.ip || '').trim();
      if (!ip) return;
      setAllowedIpsText((prev) => {
        const items = prev.split(/[\n,]+/).map((v) => v.trim()).filter(Boolean);
        if (items.includes(ip)) return prev;
        return [...items, ip].join('\n');
      });
    } catch {
      setError(t('Gagal mendeteksi IP saat ini.', language));
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const allowedIps = allowedIpsText
        .split(/[\n,]+/)
        .map((value) => value.trim())
        .filter(Boolean);
      const body: Record<string, unknown> = {
        name,
        email,
        allowedIps,
        proxyEnabled,
        proxyType,
        proxyHost: proxyHost.trim() || null,
        proxyPort: proxyPort.trim() ? Number(proxyPort) : null,
        proxyUsername: proxyUsername.trim() || null
      };
      if (clearProxyPassword) body.proxyPassword = null;
      else if (proxyPassword) body.proxyPassword = proxyPassword;

      const data = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body
      });
      setUser(data.user);
      setAllowedIpsText((data.user.allowedIps || []).join('\n'));
      setProxyPassword('');
      setClearProxyPassword(false);
      setSuccess(t('Profil berhasil diperbarui.', language));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal memperbarui profil.', language));
    } finally {
      setBusy(false);
    }
  };

  const liveUptimeMs = stats
    ? stats.totalUptimeMs + Math.max(0, now - statsFetchedAt) * stats.activeBots
    : 0;

  return (
    <div className="space-y-7">
      <DashboardHeader title={t('Profil Saya', language)} subtitle={t('Lihat dan perbarui informasi akun Anda.', language)} />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}
      {success ? <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 animate-fade-in">{success}</div> : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr] stagger-in">
        <Card className="smooth-card p-6">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-500/20 text-2xl font-semibold text-brand-300 ring-1 ring-brand-500/25">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-semibold text-white">{user.name}</h2>
              <p className="mt-1 truncate text-sm text-slate-500">{user.email}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-1 text-xs text-violet-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> {user.role}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/15 px-2.5 py-1 text-xs text-brand-300">
                  <Zap className="h-3.5 w-3.5" /> {user.plan}
                </span>
              </div>
            </div>
          </div>

          <form onSubmit={(event) => void save(event)} className="mt-7 space-y-5 border-t border-white/5 pt-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label={t('Nama lengkap', language)}>
                <Input required minLength={3} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="Email">
                <Input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              </Field>
            </div>
            <Field
              label="Whitelist IP"
              hint="Kosongkan untuk mengizinkan semua IP. Satu IP atau CIDR per baris, contoh: 203.0.113.10 atau 10.0.0.0/24."
            >
              <Textarea
                value={allowedIpsText}
                onChange={(event) => setAllowedIpsText(event.target.value)}
                placeholder={'203.0.113.10\n2001:db8::/32'}
                className="min-h-[110px] font-mono text-xs"
              />
              <div className="mt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void fillMyIp()}>
                  Gunakan IP saya
                </Button>
              </div>
            </Field>

            <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-200">Proxy bot</p>
                  <p className="text-xs text-slate-500">Saat bot start, koneksi ke server Minecraft akan melewati proxy ini.</p>
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={proxyEnabled}
                    onChange={(event) => setProxyEnabled(event.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-ink-950/70"
                  />
                  Aktifkan
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Tipe proxy">
                  <Select value={proxyType} onChange={(event) => setProxyType(event.target.value as 'socks4' | 'socks5')} disabled={!proxyEnabled}>
                    <option value="socks5">SOCKS5</option>
                    <option value="socks4">SOCKS4</option>
                  </Select>
                </Field>
                <Field label="Port proxy">
                  <Input
                    type="number"
                    min={1}
                    max={65535}
                    value={proxyPort}
                    onChange={(event) => setProxyPort(event.target.value)}
                    placeholder="1080"
                    disabled={!proxyEnabled}
                  />
                </Field>
              </div>

              <Field label="Host proxy">
                <Input
                  value={proxyHost}
                  onChange={(event) => setProxyHost(event.target.value)}
                  placeholder="proxy.example.com"
                  disabled={!proxyEnabled}
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Username proxy (opsional)">
                  <Input
                    value={proxyUsername}
                    onChange={(event) => setProxyUsername(event.target.value)}
                    placeholder="username"
                    disabled={!proxyEnabled}
                  />
                </Field>
                <Field label="Password proxy (opsional)" hint={user.proxyPasswordSet ? 'Password sudah disetel. Isi untuk mengganti.' : undefined}>
                  <Input
                    type="password"
                    value={proxyPassword}
                    onChange={(event) => {
                      setProxyPassword(event.target.value);
                      if (event.target.value) setClearProxyPassword(false);
                    }}
                    placeholder={user.proxyPasswordSet ? '••••••••' : 'password'}
                    disabled={!proxyEnabled || clearProxyPassword}
                  />
                </Field>
              </div>

              {user.proxyPasswordSet ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={clearProxyPassword}
                    onChange={(event) => {
                      setClearProxyPassword(event.target.checked);
                      if (event.target.checked) setProxyPassword('');
                    }}
                    disabled={!proxyEnabled}
                  />
                  Hapus password proxy yang tersimpan
                </label>
              ) : null}
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={busy} icon={<Save className="h-4 w-4" />}>{t('Simpan profil', language)}</Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5 stagger-in">
          <Card className="smooth-card p-5">
            <h2 className="font-semibold text-white">{t('Informasi akun', language)}</h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-center gap-3 text-slate-300"><UserRound className="h-4 w-4 shrink-0 text-slate-500" /> ID: <span className="font-mono text-xs text-slate-500">{user.id.slice(0, 12)}...</span></li>
              <li className="flex items-start gap-3 text-slate-300"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" /> <span className="min-w-0 break-all">{user.email}</span></li>
              <li className="flex items-start gap-3 text-slate-300"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" /> <span className="min-w-0">{t('Bergabung {date}', language, { date: formatDate(user.createdAt, language) })}</span></li>
            </ul>
          </Card>

          <Card className="smooth-card p-5">
            <h2 className="font-semibold text-white">{t('Aktivitas bot', language)}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs text-slate-500">{t('Total bot', language)}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-white">{stats?.totalBots ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs text-slate-500">{t('Aktif', language)}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-white">{stats?.activeBots ?? '—'}</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-xs text-slate-500">{t('Total uptime', language)}</p>
              <p className="mt-1 font-mono text-sm tabular-nums text-brand-300">{stats ? formatDuration(liveUptimeMs) : '—'}</p>
            </div>
            <Link href="/dashboard/settings" className="mt-4 inline-flex text-xs font-medium text-brand-300 hover:text-brand-200">
              {t('Atur preferensi akun →', language)}
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
