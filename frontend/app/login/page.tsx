'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, AtSign, Box, Clock3, Lock, Mail, ShieldCheck } from 'lucide-react';
import { isApprovalRequired, useAuth, type LoginApprovalRequired } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { API_URL, api, ApiError } from '@/lib/api';
import {
  AuthCheckbox,
  AuthDivider,
  AuthField,
  AuthHeading,
  AuthInput,
  AuthLogo,
  AuthNotice,
  AuthShell,
  AuthSubmit,
  DiscordIcon,
  MinecraftIcon,
  PasswordInput
} from '@/components/auth-ui';
import { afterAuthPath } from '@/lib/plans';

const DISCORD_ERRORS: Record<string, { id: string; en: string }> = {
  DISCORD_NOT_CONFIGURED: {
    id: 'Login Discord belum dikonfigurasi. Hubungi admin panel untuk mengisi kredensial Discord OAuth.',
    en: 'Discord sign-in is not configured. Ask the panel admin to set up Discord OAuth credentials.'
  },
  DISCORD_INVALID_STATE: {
    id: 'Sesi login Discord kedaluwarsa. Silakan coba lagi.',
    en: 'The Discord sign-in session expired. Please try again.'
  },
  DISCORD_OAUTH_FAILED: {
    id: 'Login Discord gagal. Coba lagi dari awal.',
    en: 'Discord sign-in failed. Please start again.'
  },
  DISCORD_EMAIL_NOT_VERIFIED: {
    id: 'Email Discord harus terverifikasi sebelum dipakai login. Verifikasi email di akun Discord Anda.',
    en: 'Your Discord email must be verified before signing in. Verify it in your Discord account.'
  },
  DISCORD_ALREADY_LINKED: {
    id: 'Email ini sudah ditautkan ke akun Discord lain.',
    en: 'This email is already linked to another Discord account.'
  },
  ACCOUNT_DISABLED: {
    id: 'Akun dinonaktifkan. Hubungi admin panel.',
    en: 'This account is disabled. Contact the panel admin.'
  },
  INTERNAL: {
    id: 'Terjadi kesalahan saat login Discord. Coba lagi nanti.',
    en: 'Something went wrong during Discord sign-in. Please try again later.'
  }
};

function LoginContent() {
  const { login, verifyEmail, resendVerification, user, loading, navigate } = useAuth();
  const { language } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [otp, setOtp] = useState('');
  const [resending, setResending] = useState(false);
  const [approval, setApproval] = useState<LoginApprovalRequired['approval'] | null>(null);
  const credentials = useRef({ email, password });
  credentials.current = { email, password };
  const polling = useRef(false);

  // Dibaca lewat useSearchParams (di dalam Suspense) agar render server dan
  // hidrasi klien menghasilkan markup yang sama.
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const safeNext = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/dashboard';
  const discordErrorCode = searchParams.get('discord_error') ?? '';
  const discordError = DISCORD_ERRORS[discordErrorCode] ?? DISCORD_ERRORS.INTERNAL;

  useEffect(() => {
    if (!loading && user && !submitting) navigate(afterAuthPath(user, safeNext));
  }, [loading, user, submitting, safeNext, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    let success = false;
    try {
      const result = await login(email, password);
      if (isApprovalRequired(result)) {
        success = true;
        setApproval(result.approval);
        setNotice(result.message);
        return;
      }
      success = true;
      navigate(afterAuthPath(result.user, safeNext));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true);
        setNotice(language === 'id' ? 'Email Anda belum diverifikasi. Masukkan kode OTP yang dikirim ke email Anda.' : 'Your email is not verified. Enter the OTP code sent to your email.');
        try {
          await resendVerification(email);
        } catch {
          // abaikan; user bisa kirim ulang manual
        }
      } else {
        setError(err instanceof Error ? err.message : (language === 'id' ? 'Gagal masuk. Coba lagi.' : 'Failed to sign in. Please try again.'));
      }
    } finally {
      if (!success) setSubmitting(false);
    }
  };

  // Polling ringan sampai pemilik akun menekan Setujui/Tolak (email atau dashboard).
  const checkApproval = async () => {
    if (!approval || polling.current) return;
    polling.current = true;
    try {
      const data = await api<{ approval: { status: string } }>(
        `/api/auth/login-approval/${encodeURIComponent(approval.id)}`
      );
      const status = data.approval.status;
      if (status === 'APPROVED' || status === 'CONSUMED') {
        const saved = credentials.current;
        const result = await login(saved.email, saved.password, approval.id);
        if (!isApprovalRequired(result)) navigate(afterAuthPath(result.user, safeNext));
        return;
      }
      if (status === 'DENIED') {
        setError(language === 'id'
          ? 'Akses ditolak oleh pemilik akun. Semua sesi telah dicabut.'
          : 'Access was denied by the account owner. All sessions have been revoked.');
        setApproval(null);
        setSubmitting(false);
        return;
      }
      if (status === 'EXPIRED') {
        setError(language === 'id'
          ? 'Permintaan persetujuan kedaluwarsa. Silakan coba login lagi.'
          : 'The approval request expired. Please try signing in again.');
        setApproval(null);
        setSubmitting(false);
      }
    } catch {
      // Gangguan jaringan: lanjut polling sampai status berubah.
    } finally {
      polling.current = false;
    }
  };

  useEffect(() => {
    if (!approval) return;
    void checkApproval();
    const timer = window.setInterval(() => void checkApproval(), 3000);
    return () => window.clearInterval(timer);
  }, [approval]);

  const submitVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const normalizedOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (normalizedOtp.length !== 6) {
      setError(language === 'id' ? 'Masukkan kode OTP 6 digit.' : 'Enter the 6-digit OTP code.');
      return;
    }
    setSubmitting(true);
    let success = false;
    try {
      const verifiedUser = await verifyEmail({ email, code: normalizedOtp });
      success = true;
      navigate(afterAuthPath(verifiedUser, safeNext));
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Kode OTP tidak valid.' : 'Invalid OTP code.'));
    } finally {
      if (!success) setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setNotice('');
    setResending(true);
    try {
      const result = await resendVerification(email);
      if (result.alreadyVerified) {
        setNotice(language === 'id' ? 'Email sudah terverifikasi. Silakan login kembali.' : 'Email is already verified. Please sign in again.');
        setNeedsVerification(false);
        return;
      }
      setNotice(language === 'id' ? `Kode OTP baru telah dikirim ke ${email}.` : `A new OTP code has been sent to ${email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Gagal mengirim ulang kode OTP.' : 'Failed to resend OTP code.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell>
      <AuthLogo icon={Box} label={language === 'id' ? 'Kembali ke beranda' : 'Back to home'} />
      <AuthHeading
        title={language === 'id' ? 'Selamat Datang Kembali' : 'Welcome Back'}
        subtitle={language === 'id' ? 'Masuk ke panel kontrol untuk mengelola instans bot Minecraft Anda secara real-time.' : 'Sign in to the control panel to manage your Minecraft bot instances in real time.'}
      />

      {discordErrorCode ? <div className="mt-5"><AuthNotice>{discordError[language]}</AuthNotice></div> : null}

      <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <a
          href={`${API_URL}/api/auth/discord/start?next=${encodeURIComponent(safeNext)}`}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-[12px] font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
        >
          <DiscordIcon className="h-4 w-4 text-[#8c9cff]" /> {language === 'id' ? 'Login Discord' : 'Discord Login'}
        </a>
        <button
          type="button"
          onClick={() => setNotice(language === 'id' ? 'Autentikasi akun Minecraft belum tersedia. Gunakan kredensial portal Anda.' : 'Minecraft account authentication is not available yet. Use your portal credentials.')}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-[12px] font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
        >
          <MinecraftIcon className="h-4 w-4 text-brand-300" /> {language === 'id' ? 'Akun Minecraft' : 'Minecraft Account'}
        </button>
      </div>

      <AuthDivider>{language === 'id' ? 'Atau masuk dengan kredensial' : 'Or sign in with credentials'}</AuthDivider>

      {approval ? (
        <div className="space-y-4 rounded-2xl border border-brand-400/20 bg-brand-500/[0.06] p-5">
          {error ? <AuthNotice>{error}</AuthNotice> : null}
          {notice ? <AuthNotice tone="info">{notice}</AuthNotice> : null}

          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-500/15 text-brand-300">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">
                {language === 'id' ? 'Menunggu persetujuan pemilik akun' : 'Waiting for account owner approval'}
              </p>
              <p className="text-xs text-slate-400">
                {language === 'id'
                  ? 'Login dari IP ini tidak diblokir. Setujui lewat email atau dashboard di perangkat lain.'
                  : 'This IP is not blocked. Approve it from your email or another logged-in device.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs text-slate-300">
            <p className="flex items-center gap-2">
              <AtSign className="h-3.5 w-3.5 text-brand-300" />
              IP: <span className="font-mono font-semibold text-white">{approval.ip}</span>
            </p>
            <p className="mt-2 flex items-center gap-2 text-slate-400">
              <Clock3 className="h-3.5 w-3.5" />
              {language === 'id' ? 'Berlaku sampai' : 'Valid until'}{' '}
              {new Date(approval.expiresAt).toLocaleTimeString()}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void checkApproval()}
            className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 text-xs font-semibold text-slate-200 transition hover:border-brand-400/30 hover:text-white"
          >
            {language === 'id' ? 'Cek status sekarang' : 'Check status now'}
          </button>
          <button
            type="button"
            onClick={() => {
              setApproval(null);
              setError('');
              setNotice('');
              setSubmitting(false);
            }}
            className="w-full text-center text-xs text-slate-400 transition hover:text-slate-200"
          >
            {language === 'id' ? 'Kembali ke login' : 'Back to login'}
          </button>
        </div>
      ) : needsVerification ? (
        <form onSubmit={(event) => void submitVerify(event)} className="space-y-4">
          {error ? <AuthNotice>{error}</AuthNotice> : null}
          {notice ? <AuthNotice tone="info">{notice}</AuthNotice> : null}

          <AuthField label="Email" uppercase>
            <AuthInput icon={AtSign} type="email" value={email} disabled readOnly />
          </AuthField>

          <AuthField label={language === 'id' ? 'Kode OTP' : 'OTP Code'} uppercase>
            <AuthInput
              icon={Mail}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder={language === 'id' ? 'Masukkan 6 digit kode' : 'Enter 6-digit code'}
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </AuthField>

          <AuthSubmit loading={submitting}>
            <ShieldCheck className="h-4 w-4" /> {language === 'id' ? 'Verifikasi & Masuk' : 'Verify & Sign In'}
          </AuthSubmit>

          <div className="flex items-center justify-between gap-3 text-[12px] text-slate-400">
            <button
              type="button"
              onClick={() => {
                setNeedsVerification(false);
                setOtp('');
                setError('');
                setNotice('');
              }}
              className="transition hover:text-slate-200"
            >
              {language === 'id' ? 'Kembali ke login' : 'Back to login'}
            </button>
            <button
              type="button"
              disabled={resending}
              onClick={() => void handleResend()}
              className="font-semibold text-brand-300 transition hover:text-brand-200 disabled:opacity-60"
            >
              {resending ? (language === 'id' ? 'Mengirim...' : 'Sending...') : (language === 'id' ? 'Kirim ulang OTP' : 'Resend OTP')}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {error ? <AuthNotice>{error}</AuthNotice> : null}
          {notice ? <AuthNotice tone="info">{notice}</AuthNotice> : null}

          <AuthField
            label={language === 'id' ? 'Email atau Username' : 'Email or Username'}
            aside={<span className="text-[10px] font-semibold uppercase tracking-wider text-brand-300">Portal_ID</span>}
          >
            <AuthInput
              icon={AtSign}
              type="text"
              autoComplete="email"
              required
              placeholder={language === 'id' ? 'admin@minebotpanel.local atau nama akun' : 'admin@minebotpanel.local or account name'}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </AuthField>

          <AuthField
            label={language === 'id' ? 'Kata Sandi' : 'Password'}
            aside={
              <Link
                href="/forgot-password"
                className="text-[11px] font-semibold text-sky-400 transition hover:text-sky-300"
              >
                {language === 'id' ? 'Lupa kata sandi?' : 'Forgot password?'}
              </Link>
            }
          >
            <PasswordInput
              icon={Lock}
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </AuthField>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
            <AuthCheckbox checked={remember} onChange={setRemember}>
              {language === 'id' ? 'Ingat perangkat ini 30 hari' : 'Remember this device for 30 days'}
            </AuthCheckbox>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-brand-300">
              <ShieldCheck className="h-3.5 w-3.5" /> AES-256 / SSL Active
            </span>
          </div>

          <AuthSubmit loading={submitting}>
            {language === 'id' ? 'Masuk ke Panel Kontrol' : 'Sign In to Control Panel'} <ArrowRight className="h-4 w-4" />
          </AuthSubmit>
        </form>
      )}

      <p className="mt-6 text-center text-[12px] text-slate-400">
        {language === 'id' ? 'Belum memiliki akun bot worker?' : "Don't have a bot worker account?"}{' '}
        <Link href="/register" className="font-semibold text-brand-300 transition hover:text-brand-200">
          {language === 'id' ? 'Daftar sekarang' : 'Register now'}
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthShell><p className="text-sm text-slate-400">Memuat...</p></AuthShell>}>
      <LoginContent />
    </Suspense>
  );
}
