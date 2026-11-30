'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, AtSign, Box, Clock3, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { api, ApiError } from '@/lib/api';
import { AuthHeading, AuthLogo, AuthNotice, AuthShell } from '@/components/auth-ui';
import { afterAuthPath } from '@/lib/plans';

interface ApprovalView {
  id: string;
  ip: string;
  status: string;
  expiresAt: string;
}

type Stage = 'loading' | 'approval' | 'error';

export default function DiscordAuthPage() {
  const { refresh, navigate } = useAuth();
  const { language } = useLanguage();
  const [stage, setStage] = useState<Stage>('loading');
  const [error, setError] = useState('');
  const [approval, setApproval] = useState<ApprovalView | null>(null);
  const params = useRef({ approvalId: '', next: '/dashboard' });
  const checking = useRef(false);

  const text = (id: string, en: string) => (language === 'id' ? id : en);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const status = query.get('status') || '';
    const approvalId = query.get('approvalId') || '';
    const rawNext = query.get('next') || '';
    const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';
    params.current = { approvalId, next };

    if (status === 'success') {
      void (async () => {
        try {
          const user = await refresh();
          if (user) {
            navigate(afterAuthPath(user, next));
          } else {
            setError(text('Sesi login belum terbentuk. Silakan coba login Discord lagi.', 'The session was not created. Please try Discord sign-in again.'));
            setStage('error');
          }
        } catch {
          setError(text('Gagal memuat sesi. Silakan coba lagi.', 'Failed to load the session. Please try again.'));
          setStage('error');
        }
      })();
      return;
    }

    if (status === 'approval' && approvalId) {
      setStage('approval');
      return;
    }

    setError(text('Status login Discord tidak dikenali. Silakan coba lagi.', 'Unknown Discord sign-in status. Please try again.'));
    setStage('error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, navigate]);

  const checkApproval = useCallback(async () => {
    const approvalId = params.current.approvalId;
    if (!approvalId || checking.current) return;
    checking.current = true;
    try {
      const data = await api<{ approval: ApprovalView }>(
        `/api/auth/login-approval/${encodeURIComponent(approvalId)}`
      );
      const current = data.approval;
      setApproval(current);
      if (current.status === 'APPROVED' || current.status === 'CONSUMED') {
        await api('/api/auth/discord/complete', { method: 'POST', body: { approvalId } });
        const user = await refresh();
        if (user) {
          navigate(afterAuthPath(user, params.current.next));
        } else {
          setError(text('Gagal membuka sesi setelah persetujuan. Silakan coba lagi.', 'Could not open the session after approval. Please try again.'));
          setStage('error');
        }
        return;
      }
      if (current.status === 'DENIED') {
        setError(text('Akses ditolak oleh pemilik akun. Semua sesi telah dicabut.', 'Access was denied by the account owner. All sessions have been revoked.'));
        setStage('error');
      } else if (current.status === 'EXPIRED') {
        setError(text('Permintaan persetujuan kedaluwarsa. Silakan login Discord lagi.', 'The approval request expired. Please sign in with Discord again.'));
        setStage('error');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setStage('error');
      }
      // Gangguan jaringan: tetap lanjut polling.
    } finally {
      checking.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, navigate]);

  useEffect(() => {
    if (stage !== 'approval') return;
    void checkApproval();
    const timer = window.setInterval(() => void checkApproval(), 3000);
    return () => window.clearInterval(timer);
  }, [stage, checkApproval]);

  return (
    <AuthShell>
      <AuthLogo icon={Box} label={text('Kembali ke beranda', 'Back to home')} />
      <AuthHeading
        title={text('Login Discord', 'Discord sign-in')}
        subtitle={text(
          'Menyelesaikan masuk ke panel dengan akun Discord Anda.',
          'Finishing your sign-in with your Discord account.'
        )}
      />

      <div className="mt-7">
        {stage === 'loading' ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-8 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-brand-300" />
            <p className="text-sm text-slate-300">
              {text('Membuka panel...', 'Opening your panel...')}
            </p>
          </div>
        ) : null}

        {stage === 'approval' ? (
          <div className="space-y-4 rounded-2xl border border-brand-400/20 bg-brand-500/[0.06] p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-500/15 text-brand-300">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {text('Menunggu persetujuan pemilik akun', 'Waiting for account owner approval')}
                </p>
                <p className="text-xs text-slate-400">
                  {text(
                    'Setujui lewat email atau dashboard di perangkat lain. Halaman ini akan berlanjut otomatis.',
                    'Approve from your email or another logged-in device. This page will continue automatically.'
                  )}
                </p>
              </div>
            </div>
            {approval ? (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs text-slate-300">
                <p className="flex items-center gap-2">
                  <AtSign className="h-3.5 w-3.5 text-brand-300" />
                  IP: <span className="font-mono font-semibold text-white">{approval.ip}</span>
                </p>
                <p className="mt-2 flex items-center gap-2 text-slate-400">
                  <Clock3 className="h-3.5 w-3.5" />
                  {text('Berlaku sampai', 'Valid until')} {new Date(approval.expiresAt).toLocaleTimeString()}
                </p>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => void checkApproval()}
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-xs font-semibold text-slate-200 transition hover:border-brand-400/30 hover:text-white"
            >
              {text('Cek status sekarang', 'Check status now')}
            </button>
            <Link href="/login" className="block w-full text-center text-xs text-slate-400 transition hover:text-slate-200">
              {text('Kembali ke login', 'Back to login')}
            </Link>
          </div>
        ) : null}

        {stage === 'error' ? (
          <div className="space-y-4">
            <AuthNotice>{error}</AuthNotice>
            <Link
              href="/login"
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-400 to-brand-600 text-[12px] font-semibold text-ink-950 transition hover:from-brand-300 hover:to-brand-500"
            >
              {text('Kembali ke login', 'Back to login')} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : null}
      </div>
    </AuthShell>
  );
}
