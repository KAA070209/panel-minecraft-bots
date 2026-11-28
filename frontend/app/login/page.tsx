'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, AtSign, Box, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { ApiError } from '@/lib/api';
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

export default function LoginPage() {
  const router = useRouter();
  const { login, verifyEmail, resendVerification, user, loading } = useAuth();
  const { language } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showDemo, setShowDemo] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [otp, setOtp] = useState('');
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(afterAuthPath(user));
  }, [loading, user, router]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(afterAuthPath(loggedIn, next && next.startsWith('/') ? next : '/dashboard'));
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
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
    setNotice('');
  };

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
    try {
      const verifiedUser = await verifyEmail({ email, code: normalizedOtp });
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(afterAuthPath(verifiedUser, next && next.startsWith('/') ? next : '/dashboard'));
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Kode OTP tidak valid.' : 'Invalid OTP code.'));
    } finally {
      setSubmitting(false);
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

      <div className="mt-7 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setNotice(language === 'id' ? 'Masuk dengan Discord belum tersedia. Gunakan kredensial portal Anda.' : 'Discord sign-in is not available yet. Use your portal credentials.')}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-[12px] font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
        >
          <DiscordIcon className="h-4 w-4 text-[#8c9cff]" /> {language === 'id' ? 'Login Discord' : 'Discord Login'}
        </button>
        <button
          type="button"
          onClick={() => setNotice(language === 'id' ? 'Autentikasi akun Minecraft belum tersedia. Gunakan kredensial portal Anda.' : 'Minecraft account authentication is not available yet. Use your portal credentials.')}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-[12px] font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
        >
          <MinecraftIcon className="h-4 w-4 text-brand-300" /> {language === 'id' ? 'Akun Minecraft' : 'Minecraft Account'}
        </button>
      </div>

      <AuthDivider>{language === 'id' ? 'Atau masuk dengan kredensial' : 'Or sign in with credentials'}</AuthDivider>

      {needsVerification ? (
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

      <div className="mt-4 text-center">
        <button type="button" onClick={() => setShowDemo((value) => !value)} className="text-[10px] text-slate-600 transition hover:text-slate-400">
          {showDemo ? (language === 'id' ? 'Sembunyikan akun demo' : 'Hide demo accounts') : (language === 'id' ? 'Gunakan akun demo' : 'Use demo account')}
        </button>
        {showDemo ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('demo@minebotpanel.local', 'Demo12345')}
              className="rounded-lg border border-white/10 bg-white/[0.02] px-2 py-2 text-[10px] text-slate-400 transition hover:border-brand-400/40 hover:text-white"
            >
              <span className="font-semibold text-brand-300">User</span>
              <br />demo@minebotpanel.local
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin@minebotpanel.local', 'Admin12345')}
              className="rounded-lg border border-white/10 bg-white/[0.02] px-2 py-2 text-[10px] text-slate-400 transition hover:border-brand-400/40 hover:text-white"
            >
              <span className="font-semibold text-violet-300">Admin</span>
              <br />admin@minebotpanel.local
            </button>
          </div>
        ) : null}
      </div>
    </AuthShell>
  );
}
