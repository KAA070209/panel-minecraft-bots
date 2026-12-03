'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, KeyRound, Lock, ShieldAlert, Trash2, Zap } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { Button, Card, DashboardHeader, Field, Input, Modal, Toggle } from '@/components/ui';
import { planLabel } from '@/lib/plans';

export default function SettingsPage() {
  const router = useRouter();
  const { user, setUser, logout } = useAuth();
  const { language } = useLanguage();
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
      setSuccess(t('Preferensi notifikasi disimpan.', language));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal menyimpan preferensi.', language));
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
      setSuccess(t('Password berhasil diperbarui.', language));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal memperbarui password.', language));
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/auth/account', { method: 'DELETE' });
      await logout().catch(() => undefined); // akun sudah terhapus, cookie tak lagi berguna
      router.replace('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal menghapus akun.', language));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      <DashboardHeader title={t('Pengaturan', language)} subtitle={t('Atur preferensi akun dan keamanan sesi Anda.', language)} />

      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}
      {success ? <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 animate-fade-in">{success}</div> : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 stagger-in">
        <Card className="smooth-card p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><Zap className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">{t('Paket & kuota', language)}</h2>
              <p className="text-xs text-slate-500">{t('Informasi langganan akun Anda.', language)}</p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="text-xs text-slate-500">{t('Paket saat ini', language)}</p>
              <p className="mt-1.5 text-lg font-semibold text-white">{user ? planLabel(user.plan) : '—'}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="text-xs text-slate-500">{t('Batas bot', language)}</p>
              <p className="mt-1.5 text-lg font-semibold text-white">{user?.botLimit ?? '—'} bot</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-slate-500">
              {t('Kuota mengikuti paket yang Anda pilih. Administrator juga dapat menyesuaikannya.', language)}
            </p>
            <Link href="/dashboard/plans">
              <Button variant="outline" size="sm">{t('Kelola paket', language)}</Button>
            </Link>
          </div>
        </Card>

        <Card className="smooth-card p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500/15 text-sky-300"><Bell className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">{t('Notifikasi', language)}</h2>
              <p className="text-xs text-slate-500">{t('Preferensi pemberitahuan akun.', language)}</p>
            </div>
          </div>
          <div className="mt-6">
            <Toggle
              checked={Boolean(user?.notificationEnabled)}
              onChange={(value) => void updateNotification(value)}
              label={t('Aktifkan notifikasi', language)}
              description={t('Terima pemberitahuan terkait aktivitas bot di akun Anda.', language)}
            />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            {t('Status notifikasi tersimpan di profil Anda dan dapat diubah kapan saja.', language)}
          </p>
        </Card>
      </div>

      <Card className="smooth-card p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/15 text-violet-300"><KeyRound className="h-5 w-5" /></span>
          <div>
            <h2 className="font-semibold text-white">{t('Ubah password', language)}</h2>
            <p className="text-xs text-slate-500">{t('Gunakan password minimal 8 karakter.', language)}</p>
          </div>
        </div>
        <form onSubmit={(event) => void changePassword(event)} className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Field label={t('Password lama', language)}>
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
          <Field label={t('Password baru', language)}>
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })}
            />
          </Field>
          <Field label={t('Konfirmasi password baru', language)}>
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
            <Button type="submit" loading={busy}>{t('Perbarui password', language)}</Button>
          </div>
        </form>
      </Card>

      <Card className="smooth-card border-rose-500/20 p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500/15 text-rose-300"><ShieldAlert className="h-5 w-5" /></span>
          <div>
            <h2 className="font-semibold text-white">{t('Zona berbahaya', language)}</h2>
            <p className="text-xs text-slate-500">{t('Tindakan ini tidak dapat dibatalkan.', language)}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-white">{t('Hapus akun', language)}</p>
            <p className="mt-1 text-xs text-slate-400">{t('Semua bot akan dimatikan dan data akun dihapus permanen.', language)}</p>
          </div>
          <Button variant="danger" onClick={() => setConfirmDelete(true)} icon={<Trash2 className="h-4 w-4" />}>{t('Hapus akun', language)}</Button>
        </div>
      </Card>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('Hapus akun secara permanen?', language)}>
        <p className="text-sm leading-relaxed text-slate-400">
          {t('Anda akan kehilangan semua bot, server tersimpan, dan riwayat log. Pastikan Anda benar-benar ingin melanjutkan.', language)}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDelete(false)}>{t('Batal', language)}</Button>
          <Button variant="danger" loading={busy} onClick={() => void deleteAccount()}>{t('Ya, hapus akun', language)}</Button>
        </div>
      </Modal>
    </div>
  );
}
