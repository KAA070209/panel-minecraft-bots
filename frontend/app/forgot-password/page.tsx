'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, AtSign, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import {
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
import { api, ApiError } from '@/lib/api';

type Step = 'request' | 'verify' | 'reset' | 'done';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleCooldownError = (err: unknown): boolean => {
    if (err instanceof ApiError && err.code === 'OTP_RESEND_COOLDOWN') {
      setCooldown(err.retryAfterSeconds && err.retryAfterSeconds > 0 ? err.retryAfterSeconds : 60);
      return true;
    }
    return false;
  };

  const submitRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cooldown > 0) return;
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      await api<{ ok: boolean; message?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email }
      });
      setStep('verify');
      setInfo(`Jika email terdaftar, kode OTP reset kata sandi telah dikirim ke ${email}.`);
    } catch (err) {
      if (!handleCooldownError(err)) {
        setError(err instanceof ApiError ? err.message : 'Gagal meminta reset kata sandi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    const normalizedOtp = code.replace(/\D/g, '').slice(0, 6);
    if (normalizedOtp.length !== 6) {
      setError('Masukkan kode OTP 6 digit.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await api<{ ok: boolean; resetToken: string; expiresInMinutes?: number }>(
        '/api/auth/verify-password-reset-otp',
        {
          method: 'POST',
          body: { email, code: normalizedOtp }
        }
      );
      setResetToken(result.resetToken);
      setCode('');
      setError('');
      setStep('reset');
      setInfo('Kode OTP berhasil diverifikasi. Sekarang buat kata sandi baru Anda.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memverifikasi kode OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      await api<{ ok: boolean; message?: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: { resetToken, newPassword, confirmPassword }
      });
      setStep('done');
      setResetToken('');
      setInfo('Kata sandi berhasil direset. Silakan login dengan kata sandi baru Anda.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mereset kata sandi.');
    } finally {
      setSubmitting(false);
    }
  };

  const backToRequest = () => {
    setStep('request');
    setCode('');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setCooldown(0);
    setError('');
    setInfo('');
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError('');
    setInfo('');
    setResending(true);
    try {
      await api<{ ok: boolean; message?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email }
      });
      setCode('');
      setResetToken('');
      setStep('verify');
      setInfo(`Kode OTP baru telah dikirim ke ${email} jika email terdaftar.`);
    } catch (err) {
      if (!handleCooldownError(err)) {
        setError(err instanceof ApiError ? err.message : 'Gagal mengirim ulang kode OTP.');
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell>
      <AuthLogo icon={KeyRound} label="Kembali ke beranda" />
      <AuthHeading
        title={
          step === 'done' ? (
            <>
              Kata Sandi <span className="text-gradient-mint">Diperbarui</span>
            </>
          ) : (
            <>
              Lupa <span className="text-gradient-mint">Kata Sandi</span>
            </>
          )
        }
        subtitle={
          step === 'request'
            ? 'Masukkan email akun Anda. Kami akan mengirim kode OTP untuk verifikasi reset kata sandi.'
            : step === 'verify'
              ? `Masukkan kode OTP 6 digit yang dikirim ke ${email}.`
              : step === 'reset'
                ? `Kode OTP terverifikasi. Buat kata sandi baru untuk akun ${email}.`
                : 'Akun Anda sudah bisa digunakan dengan kata sandi baru.'
        }
      />

      {step === 'request' ? (
        <>
          <AuthDivider>Verifikasi melalui email</AuthDivider>
          <form onSubmit={(event) => void submitRequest(event)} className="space-y-4">
            {error ? <AuthNotice>{error}</AuthNotice> : null}
            {info ? <AuthNotice tone="info">{info}</AuthNotice> : null}
            {cooldown > 0 ? (
              <AuthNotice tone="info">Kode OTP sudah dikirim. Anda bisa meminta lagi dalam {cooldown} detik.</AuthNotice>
            ) : null}

            <AuthField label="Alamat email" uppercase>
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

            <AuthSubmit loading={submitting} disabled={cooldown > 0}>
              {cooldown > 0 ? (
                `Coba lagi dalam ${cooldown} detik`
              ) : (
                <>
                  <Mail className="h-4 w-4" /> Kirim Kode OTP
                </>
              )}
            </AuthSubmit>
          </form>
        </>
      ) : step === 'verify' ? (
        <form onSubmit={(event) => void submitVerify(event)} className="space-y-4">
          {error ? <AuthNotice>{error}</AuthNotice> : null}
          {info ? <AuthNotice tone="info">{info}</AuthNotice> : null}
          {cooldown > 0 ? (
            <AuthNotice tone="info">Kode OTP sudah dikirim. Anda bisa meminta lagi dalam {cooldown} detik.</AuthNotice>
          ) : null}

          <AuthField label="Email" uppercase>
            <AuthInput icon={AtSign} type="email" value={email} disabled readOnly />
          </AuthField>

          <AuthField label="Kode OTP" uppercase>
            <AuthInput
              icon={Mail}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="Masukkan 6 digit kode"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </AuthField>

          <AuthSubmit loading={submitting}>
            <ShieldCheck className="h-4 w-4" /> Verifikasi OTP
          </AuthSubmit>

          <div className="flex items-center justify-between gap-3 text-[12px] text-slate-400">
            <button type="button" onClick={backToRequest} className="transition hover:text-slate-200">
              Ubah email
            </button>
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={() => void handleResend()}
              className="font-semibold text-brand-300 transition hover:text-brand-200 disabled:opacity-60"
            >
              {cooldown > 0
                ? `Coba lagi dalam ${cooldown} detik`
                : resending
                  ? 'Mengirim...'
                  : 'Kirim ulang OTP'}
            </button>
          </div>
        </form>
      ) : step === 'reset' ? (
        <form onSubmit={(event) => void submitReset(event)} className="space-y-4">
          {error ? <AuthNotice>{error}</AuthNotice> : null}
          {info ? <AuthNotice tone="info">{info}</AuthNotice> : null}
          {cooldown > 0 ? (
            <AuthNotice tone="info">Kode OTP sudah dikirim. Anda bisa meminta lagi dalam {cooldown} detik.</AuthNotice>
          ) : null}

          <AuthField label="Kata sandi baru" uppercase>
            <PasswordInput
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              placeholder="••••••••"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </AuthField>

          <AuthField label="Konfirmasi kata sandi baru" uppercase>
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

          <AuthSubmit loading={submitting}>
            <KeyRound className="h-4 w-4" /> Simpan Kata Sandi Baru
          </AuthSubmit>

          <div className="flex items-center justify-between gap-3 text-[12px] text-slate-400">
            <button type="button" onClick={backToRequest} className="transition hover:text-slate-200">
              Batalkan
            </button>
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={() => void handleResend()}
              className="font-semibold text-brand-300 transition hover:text-brand-200 disabled:opacity-60"
            >
              {cooldown > 0
                ? `Coba lagi dalam ${cooldown} detik`
                : resending
                  ? 'Mengirim...'
                  : 'Kirim ulang OTP'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {info ? <AuthNotice tone="info">{info}</AuthNotice> : null}
          <Link
            href="/login"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-400 px-4 text-sm font-semibold text-slate-950 transition hover:bg-brand-300"
          >
            Masuk ke akun <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <p className="mt-6 text-center text-[12px] text-slate-400">
        Ingat kata sandi Anda?{' '}
        <Link href="/login" className="font-semibold text-brand-300 transition hover:text-brand-200">
          Kembali ke login
        </Link>
      </p>
    </AuthShell>
  );
}
