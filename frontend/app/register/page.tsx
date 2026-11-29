'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, AtSign, Bot, Check, Mail, ShieldCheck, User, Zap } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { AuthLoadingScreen } from '@/components/AuthLoadingScreen';
import { useLanguage } from '@/components/LanguageProvider';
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
  PasswordInput
} from '@/components/auth-ui';
import { afterAuthPath } from '@/lib/plans';
import { cn } from '@/lib/utils';

/** Pesan progres mengikuti tahap endpoint auth di backend, bukan durasi tetap. */
const LOADING_STEPS: Record<'id' | 'en', Record<'register' | 'verify' | 'resend', string[]>> = {
  id: {
    register: ['Menghubungkan ke server...', 'Menyimpan data pendaftaran...', 'Menyiapkan kode OTP...'],
    verify: ['Memeriksa kode OTP...', 'Membuat akun dan worker...', 'Menyiapkan panel Anda...'],
    resend: ['Menghubungkan ke server...', 'Mengirim ulang kode OTP...']
  },
  en: {
    register: ['Connecting to the server...', 'Saving registration details...', 'Preparing the OTP code...'],
    verify: ['Checking the OTP code...', 'Creating your account and worker...', 'Preparing your panel...'],
    resend: ['Connecting to the server...', 'Resending the OTP code...']
  }
};

export default function RegisterPage() {
  const { register, verifyEmail, resendVerification, user, loading, navigate } = useAuth();
  const { language } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<'register' | 'verify'>('register');
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resending, setResending] = useState(false);
  // Kunci sinkron: cegah request dobel bila tombol diklik dua kali sebelum
  // React sempat merender loading screen (misal saat backend sedang lambat).
  const busyRef = useRef(false);

  useEffect(() => {
    if (!loading && user && !submitting) navigate(afterAuthPath(user));
  }, [loading, user, submitting, navigate]);

  const strengthChecks = [
    password.length >= 8,
    /[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password),
    /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password) && password.length >= 10
  ];
  const strength = strengthChecks.filter(Boolean).length;
  const passwordStatus = !password ? (language === 'id' ? 'Belum terisi' : 'Empty') : strength >= 3 ? (language === 'id' ? 'Kuat' : 'Strong') : (language === 'id' ? 'Terisi' : 'Entered');

  const submitRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    if (password !== confirmPassword) {
      setError(language === 'id' ? 'Konfirmasi kata sandi tidak cocok.' : 'Password confirmation does not match.');
      return;
    }
    if (!agree) {
      setError(language === 'id' ? 'Anda harus menyetujui ketentuan layanan dan kebijakan privasi.' : 'You must agree to the terms of service and privacy policy.');
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    try {
      const result = await register({ name, email, password, confirmPassword });
      setPendingEmail(result.email);
      setStep('verify');
      setInfo(
        language === 'id'
          ? `Kode OTP sedang dikirim ke ${result.email}. Jika belum masuk, gunakan tombol Kirim ulang OTP. Kode berlaku ${result.expiresInMinutes} menit.`
          : `OTP code is being sent to ${result.email}. If it does not arrive, use Resend OTP. Valid for ${result.expiresInMinutes} minutes.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Gagal mendaftar. Coba lagi.' : 'Registration failed. Please try again.'));
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const submitVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    const normalizedOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (normalizedOtp.length !== 6) {
      setError(language === 'id' ? 'Masukkan kode OTP 6 digit.' : 'Enter the 6-digit OTP code.');
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    let success = false;
    try {
      const verifiedUser = await verifyEmail({ email: pendingEmail, code: normalizedOtp });
      success = true;
      navigate(afterAuthPath(verifiedUser));
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Kode OTP tidak valid.' : 'Invalid OTP code.'));
    } finally {
      busyRef.current = false;
      if (!success) setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError('');
    setInfo('');
    setResending(true);
    try {
      const result = await resendVerification(pendingEmail);
      if (result.alreadyVerified) {
        setInfo(language === 'id' ? 'Email sudah terverifikasi. Silakan login.' : 'Email is already verified. Please sign in.');
        return;
      }
      setInfo(language === 'id' ? `Kode OTP baru telah dikirim ke ${pendingEmail}.` : `A new OTP code has been sent to ${pendingEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Gagal mengirim ulang kode OTP.' : 'Failed to resend OTP code.'));
    } finally {
      busyRef.current = false;
      setResending(false);
    }
  };

  // Loading ditutup hanya oleh finally handler di atas, yaitu ketika backend
  // benar-benar merespons. Tidak ada timeout buatan yang menutup lebih awal.
  const pendingAction = submitting
    ? step === 'register'
      ? 'register'
      : 'verify'
    : resending
      ? 'resend'
      : null;
  const pendingLabel =
    pendingAction === 'register'
      ? language === 'id' ? 'Membuat akun Anda...' : 'Creating your account...'
      : pendingAction === 'verify'
        ? language === 'id' ? 'Memverifikasi email Anda...' : 'Verifying your email...'
        : language === 'id' ? 'Mengirim ulang kode OTP...' : 'Resending OTP code...';
  const pendingSteps = pendingAction ? LOADING_STEPS[language][pendingAction] : undefined;

  return (
    <AuthShell>
      <AuthLogo icon={Bot} label={language === 'id' ? 'Kembali ke beranda' : 'Back to home'} />
      <AuthHeading
        title={
          step === 'register' ? (
            <>
              {language === 'id' ? 'Mulai Buat Akun' : 'Create Your'} <span className="text-gradient-mint">{language === 'id' ? 'MineBot' : 'MineBot Account'}</span>
            </>
          ) : (
            <>
              {language === 'id' ? 'Verifikasi' : 'Verify'} <span className="text-gradient-mint">Email</span>
            </>
          )
        }
        subtitle={
          step === 'register'
            ? (language === 'id' ? 'Dapatkan akses gratis instans bot Minecraft dan kendalikan farming/mining otomatis Anda dengan latensi ultra-rendah.' : 'Get free access to Minecraft bot instances and control your automated farming/mining with ultra-low latency.')
            : (language === 'id' ? `Masukkan kode OTP 6 digit yang kami kirim ke ${pendingEmail}.` : `Enter the 6-digit OTP code we sent to ${pendingEmail}.`)
        }
      />

      {step === 'register' ? (
        <>
          <AuthDivider>{language === 'id' ? 'Atau lengkapi formulir pendaftaran' : 'Or complete the registration form'}</AuthDivider>

          <form onSubmit={(event) => void submitRegister(event)} className="space-y-4">
            {error ? <AuthNotice>{error}</AuthNotice> : null}

            <AuthField label={language === 'id' ? 'Nama lengkap' : 'Full name'} uppercase>
              <AuthInput
                icon={User}
                required
                minLength={3}
                maxLength={40}
                autoComplete="name"
                placeholder={language === 'id' ? 'Contoh: Azka Pratama' : 'Example: Alex Johnson'}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </AuthField>

            <AuthField label={language === 'id' ? 'Alamat email aktif' : 'Active email address'} uppercase>
              <AuthInput
                icon={AtSign}
                type="email"
                required
                autoComplete="email"
                placeholder="nama@domain.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </AuthField>

            <AuthField
              label={language === 'id' ? 'Kata sandi baru' : 'New password'}
              uppercase
              aside={
                <span className={cn('text-[10px] font-semibold uppercase tracking-wider', password ? 'text-brand-300' : 'text-sky-400')}>
                  {passwordStatus}
                </span>
              }
            >
              <PasswordInput
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <div className="space-y-1.5 pt-0.5">
                <div className="flex gap-1.5">
                  {strengthChecks.map((met, index) => (
                    <span
                      key={index}
                      className={cn('h-1 flex-1 rounded-full transition-colors', met ? 'bg-brand-400' : 'bg-white/[0.08]')}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
                  <span className={cn(strengthChecks[0] && 'text-brand-300')}>{strengthChecks[0] ? '✓' : '—'} {language === 'id' ? 'Min. 8 Karakter' : 'Min. 8 characters'}</span>
                  <span className={cn(strengthChecks[1] && 'text-brand-300')}>{strengthChecks[1] ? '✓' : '—'} {language === 'id' ? 'Angka & Simbol' : 'Numbers & symbols'}</span>
                </div>
              </div>
            </AuthField>

            <AuthField label={language === 'id' ? 'Konfirmasi kata sandi' : 'Confirm password'} uppercase>
              <PasswordInput
                icon={ShieldCheck}
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </AuthField>

            <AuthCheckbox checked={agree} onChange={setAgree}>
              {language === 'id' ? 'Saya menyetujui ' : 'I agree to the '}
              <Link
                href="/terms"
                onClick={(event) => event.stopPropagation()}
                className="font-semibold text-brand-300 hover:text-brand-200"
              >
                {language === 'id' ? 'Ketentuan Layanan' : 'Terms of Service'}
              </Link>{' '}
              &amp;{' '}
              <Link
                href="/privacy"
                onClick={(event) => event.stopPropagation()}
                className="font-semibold text-brand-300 hover:text-brand-200"
              >
                {language === 'id' ? 'Kebijakan Privasi' : 'Privacy Policy'}
              </Link>{' '}
              {language === 'id' ? 'MineBotPanel serta mematuhi aturan server Minecraft masing-masing.' : 'of MineBotPanel and comply with each Minecraft server\'s rules.'}
            </AuthCheckbox>

            <AuthSubmit loading={submitting} disabled={resending}>
              <Zap className="h-4 w-4" /> {language === 'id' ? 'Buat Akun & Mulai Bot Gratis' : 'Create Account & Start Free Bot'}
            </AuthSubmit>

            <p className="flex items-center justify-center gap-1.5 text-center text-[10px] text-slate-500">
              <Check className="h-3 w-3 text-brand-400" /> {language === 'id' ? 'Termasuk Uji Coba Industri 14 Hari' : 'Includes 14-Day Full Industrial Trial'}
              <span className="text-slate-700">•</span> {language === 'id' ? 'Tanpa Kartu Kredit' : 'No Credit Card'}
            </p>
          </form>
        </>
      ) : (
        <form onSubmit={(event) => void submitVerify(event)} className="space-y-4">
          {error ? <AuthNotice>{error}</AuthNotice> : null}
          {info ? (
            <div className="rounded-xl border border-brand-400/20 bg-brand-400/10 px-4 py-3 text-sm text-brand-100">{info}</div>
          ) : null}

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

          <AuthSubmit loading={submitting} disabled={resending}>
            <ShieldCheck className="h-4 w-4" /> {language === 'id' ? 'Verifikasi Email' : 'Verify Email'}
          </AuthSubmit>

          <div className="flex items-center justify-between gap-3 text-[12px] text-slate-400">
            <button
              type="button"
              onClick={() => {
                setStep('register');
                setOtp('');
                setError('');
                setInfo('');
              }}
              className="transition hover:text-slate-200"
            >
              {language === 'id' ? 'Ubah data pendaftaran' : 'Edit registration data'}
            </button>
            <button
              type="button"
              disabled={resending || submitting}
              onClick={() => void handleResend()}
              className="font-semibold text-brand-300 transition hover:text-brand-200 disabled:opacity-60"
            >
              {resending ? (language === 'id' ? 'Mengirim...' : 'Sending...') : (language === 'id' ? 'Kirim ulang OTP' : 'Resend OTP')}
            </button>
          </div>
        </form>
      )}

      <p className="mt-6 text-center text-[12px] text-slate-400">
        {language === 'id' ? 'Sudah memiliki akun Master?' : 'Already have a Master account?'}{' '}
        <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-brand-300 transition hover:text-brand-200">
          {language === 'id' ? 'Masuk di sini' : 'Sign in here'} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </p>

      {pendingAction ? (
        <AuthLoadingScreen
          label={pendingLabel}
          steps={pendingSteps}
          slowHint={
            language === 'id'
              ? 'Backend sedang memproses permintaan Anda. Jangan tutup halaman ini atau kirim ulang formulir.'
              : 'The backend is still processing your request. Keep this page open and do not resubmit.'
          }
        />
      ) : null}
    </AuthShell>
  );
}
