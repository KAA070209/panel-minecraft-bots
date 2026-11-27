'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Mail, Save, ShieldCheck, UserRound, Zap } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import type { DashboardStats, User } from '@/lib/types';
import { formatDate, formatDuration } from '@/lib/utils';
import { Button, Card, DashboardHeader, Field, Input, PageLoader } from '@/components/ui';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!user) return <PageLoader label="Memuat profil..." />;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: { name, email }
      });
      setUser(data.user);
      setSuccess('Profil berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch<DashboardStats>('/api/stats')
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        // statistik opsional
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-7">
      <DashboardHeader title="Profil Saya" subtitle="Lihat dan perbarui informasi akun Anda." />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}
      {success ? <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{success}</div> : null}

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-500/20 text-2xl font-semibold text-brand-300 ring-1 ring-brand-500/25">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <h2 className="text-xl font-semibold text-white">{user.name}</h2>
              <p className="mt-1 text-sm text-slate-500">{user.email}</p>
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
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Nama lengkap">
                <Input required minLength={3} maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="Email">
                <Input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={busy} icon={<Save className="h-4 w-4" />}>Simpan profil</Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="font-semibold text-white">Informasi akun</h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-center gap-3 text-slate-300"><UserRound className="h-4 w-4 text-slate-500" /> ID: <span className="font-mono text-xs text-slate-500">{user.id.slice(0, 12)}...</span></li>
              <li className="flex items-center gap-3 text-slate-300"><Mail className="h-4 w-4 text-slate-500" /> {user.email}</li>
              <li className="flex items-center gap-3 text-slate-300"><CalendarDays className="h-4 w-4 text-slate-500" /> Bergabung {formatDate(user.createdAt)}</li>
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold text-white">Aktivitas bot</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs text-slate-500">Total bot</p>
                <p className="mt-1 text-lg font-semibold text-white">{stats?.totalBots ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-xs text-slate-500">Aktif</p>
                <p className="mt-1 text-lg font-semibold text-white">{stats?.activeBots ?? '—'}</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-xs text-slate-500">Total uptime</p>
              <p className="mt-1 font-mono text-sm text-brand-300">{stats ? formatDuration(stats.totalUptimeMs) : '—'}</p>
            </div>
            <Link href="/dashboard/settings" className="mt-4 inline-flex text-xs font-medium text-brand-300 hover:text-brand-200">
              Atur preferensi akun →
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
