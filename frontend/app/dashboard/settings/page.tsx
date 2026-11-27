'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, KeyRound, Lock, ShieldAlert, Trash2, Zap } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { Button, Card, DashboardHeader, Field, Input, Modal, Toggle } from '@/components/ui';

export default function SettingsPage() {
  const router = useRouter();
  const { user, setUser, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const updateNotification = async (value: boolean) => {
    if (!user) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await apiFetch<{ user: typeof user }>('/api/auth/profile', {
        method: 'PATCH',
        body: { notificationEnabled: value }
      });
      setUser(data.user);
      setSuccess('Preferensi notifikasi disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan preferensi.');
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/auth/password', { method: 'POST', body: passwordForm });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSuccess('Password berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui password.');
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/auth/account', { method: 'DELETE' });
      await logout();
      router.replace('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      <DashboardHeader title="Pengaturan" subtitle="Atur preferensi akun dan keamanan sesi Anda." />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}
      {success ? <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{success}</div> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><Zap className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">Paket & kuota</h2>
              <p className="text-xs text-slate-500">Informasi langganan akun Anda.</p>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="text-xs text-slate-500">Paket saat ini</p>
              <p className="mt-1.5 text-lg font-semibold text-white">{user?.plan || '—'}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="text-xs text-slate-500">Batas bot</p>
              <p className="mt-1.5 text-lg font-semibold text-white">{user?.botLimit ?? '—'} bot</p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Hubungi administrator untuk mengubah paket atau menambah kuota bot.
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500/15 text-sky-300"><Bell className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">Notifikasi</h2>
              <p className="text-xs text-slate-500">Preferensi pemberitahuan akun.</p>
            </div>
          </div>
          <div className="mt-6">
            <Toggle
              checked={Boolean(user?.notificationEnabled)}
              onChange={(value) => void updateNotification(value)}
              label="Aktifkan notifikasi"
              description="Terima pemberitahuan terkait aktivitas bot di akun Anda."
            />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Status notifikasi tersimpan di profil Anda dan dapat diubah kapan saja.
          </p>
        </Card>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/15 text-violet-300"><KeyRound className="h-5 w-5" /></span>
          <div>
            <h2 className="font-semibold text-white">Ubah password</h2>
            <p className="text-xs text-slate-500">Gunakan password minimal 8 karakter.</p>
          </div>
        </div>
        <form onSubmit={(event) => void changePassword(event)} className="mt-6 grid gap-5 lg:grid-cols-3">
          <Field label="Password lama">
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                type="password"
                required
                autoComplete="current-password"
                className="pl-10"
                value={passwordForm.currentPassword}
                onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })}
              />
            </div>
          </Field>
          <Field label="Password baru">
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
            />
          </Field>
          <Field label="Konfirmasi password baru">
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordForm.confirmPassword}
              onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })}
            />
          </Field>
          <div className="flex justify-end lg:col-span-3">
            <Button type="submit" loading={busy}>Perbarui password</Button>
          </div>
        </form>
      </Card>

      <Card className="border-rose-500/20 p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500/15 text-rose-300"><ShieldAlert className="h-5 w-5" /></span>
          <div>
            <h2 className="font-semibold text-white">Zona berbahaya</h2>
            <p className="text-xs text-slate-500">Tindakan ini tidak dapat dibatalkan.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-white">Hapus akun</p>
            <p className="mt-1 text-xs text-slate-400">Semua bot akan dimatikan dan data akun dihapus permanen.</p>
          </div>
          <Button variant="danger" onClick={() => setConfirmDelete(true)} icon={<Trash2 className="h-4 w-4" />}>Hapus akun</Button>
        </div>
      </Card>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Hapus akun secara permanen?">
        <p className="text-sm leading-relaxed text-slate-400">
          Anda akan kehilangan semua bot, server tersimpan, dan riwayat log. Pastikan Anda benar-benar ingin melanjutkan.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDelete(false)}>Batal</Button>
          <Button variant="danger" loading={busy} onClick={() => void deleteAccount()}>Ya, hapus akun</Button>
        </div>
      </Modal>
    </div>
  );
}
