'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Clock3, ShieldCheck, ShieldX } from 'lucide-react';
import { AuthHeading, AuthLogo, AuthNotice, AuthShell } from '@/components/auth-ui';
import { useLanguage } from '@/components/LanguageProvider';
import { api, ApiError } from '@/lib/api';

interface ApprovalView {
  id: string;
  ip: string;
  userAgent: string | null;
  reason: 'LOGIN' | 'SESSION';
  status: 'PENDING' | 'APPROVED' | 'DENIED' | 'EXPIRED' | 'CONSUMED';
  expiresAt: string;
  createdAt: string;
  resolvedAt: string | null;
}

function ApprovalContent() {
  const params = useSearchParams();
  const { language } = useLanguage();
  const token = params.get('token') || '';
  const [approval, setApproval] = useState<ApprovalView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setError(language === 'id' ? 'Tautan persetujuan tidak valid.' : 'Invalid approval link.');
      return;
    }
    try {
      const data = await api<{ approval: ApprovalView }>(
        `/api/auth/login-approval/token/view?token=${encodeURIComponent(token)}`
      );
      setApproval(data.approval);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat permintaan persetujuan.');
    }
  }, [token, language]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (action: 'APPROVE' | 'DENY') => {
    setError('');
    setBusy(true);
    try {
      await api('/api/auth/login-approval/token/decision', {
        method: 'POST',
        body: { token, action }
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memproses persetujuan.');
    } finally {
      setBusy(false);
    }
  };

  const resolved = approval && approval.status !== 'PENDING';

  return (
    <AuthShell>
      <AuthLogo icon={ShieldCheck} label={language === 'id' ? 'Kembali ke beranda' : 'Back to home'} />
      <AuthHeading
        title={language === 'id' ? 'Persetujuan Akses Baru' : 'Approve New Access'}
        subtitle={language === 'id'
          ? 'Perangkat/IP baru tidak langsung diblokir. Anda yang memutuskan apakah akses ini boleh dilanjutkan.'
          : 'A new device/IP is not blocked automatically. You decide whether to allow this access.'}
      />

      <div className="mt-7 space-y-4">
        {error ? <AuthNotice>{error}</AuthNotice> : null}

        {!approval && !error ? (
          <p className="text-sm text-slate-400">{language === 'id' ? 'Memuat permintaan...' : 'Loading request...'}</p>
        ) : null}

        {approval ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-500/15 text-brand-300">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {approval.reason === 'LOGIN'
                    ? (language === 'id' ? 'Permintaan login baru' : 'New sign-in request')
                    : (language === 'id' ? 'Sesi dari IP baru' : 'Session from a new IP')}
                </p>
                <p className="text-xs text-slate-400">
                  {language === 'id' ? 'Status' : 'Status'}:{' '}
                  <span className={
                    approval.status === 'APPROVED'
                      ? 'text-emerald-300'
                      : approval.status === 'DENIED'
                        ? 'text-rose-300'
                        : 'text-amber-300'
                  }>
                    {approval.status}
                  </span>
                </p>
              </div>
            </div>

            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">IP</dt>
                <dd className="font-mono font-semibold text-white">{approval.ip}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{language === 'id' ? 'Perangkat' : 'Device'}</dt>
                <dd className="max-w-[70%] truncate text-right text-slate-200">{approval.userAgent || '-'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{language === 'id' ? 'Berlaku sampai' : 'Valid until'}</dt>
                <dd className="text-slate-200">{new Date(approval.expiresAt).toLocaleString()}</dd>
              </div>
            </dl>

            {!resolved ? (
              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide('APPROVE')}
                  className="h-11 rounded-xl bg-gradient-to-r from-brand-400 to-brand-600 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                >
                  {language === 'id' ? 'Setujui & whitelist IP' : 'Approve & whitelist IP'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide('DENY')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
                >
                  <ShieldX className="h-4 w-4" /> {language === 'id' ? 'Tolak & cabut sesi' : 'Deny & revoke sessions'}
                </button>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs text-slate-300">
                {approval.status === 'APPROVED' || approval.status === 'CONSUMED'
                  ? (language === 'id'
                      ? 'Akses disetujui. IP ini sudah masuk daftar whitelist; perangkat tersebut bisa melanjutkan login.'
                      : 'Access approved. This IP is now whitelisted and can continue signing in.')
                  : (language === 'id'
                      ? 'Akses ditolak. Semua sesi akun telah dicabut.'
                      : 'Access denied. All account sessions have been revoked.')}
              </div>
            )}
          </div>
        ) : null}

        {resolved ? (
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold text-brand-300 transition hover:text-brand-200"
          >
            {language === 'id' ? 'Buka halaman login' : 'Go to sign in'} <Clock3 className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
    </AuthShell>
  );
}

export default function LoginApprovalPage() {
  return (
    <Suspense fallback={<AuthShell><p className="text-sm text-slate-400">Memuat...</p></AuthShell>}>
      <ApprovalContent />
    </Suspense>
  );
}
