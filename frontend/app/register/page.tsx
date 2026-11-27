'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bot, Check, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { Button, Field, Input } from '@/components/ui';

export default function RegisterPage() {
  const router = useRouter();
  const { register, user, loading } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      await register({ name, email, password, confirmPassword });
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftar. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-96 w-[700px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[120px]" />
      <div className="w-full max-w-5xl">
        <Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Kembali ke beranda
        </Link>
        <div className="grid overflow-hidden rounded-3xl border border-white/10 bg-ink-900/80 shadow-panel lg:grid-cols-2">
          <div className="hidden flex-col justify-between border-r border-white/10 bg-gradient-to-br from-brand-500/10 via-ink-900 to-ink-900 p-10 lg:flex">
            <div>
              <Link href="/" className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500 text-ink-950 shadow-glow"><Bot className="h-5 w-5" /></span>
                <span className="text-lg font-semibold text-white">MineBotPanel</span>
              </Link>
              <h2 className="mt-16 text-3xl font-bold leading-tight text-white">Bot Anda, kendali Anda.</h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-400">
                Satu akun untuk semua bot Minecraft Anda. Gratis untuk mulai, mudah untuk berkembang.
              </p>
            </div>
            <ul className="space-y-3">
              {['Hingga 3 bot aktif di paket gratis', 'Konsol live tanpa instalasi tambahan', 'Server favorit tersimpan otomatis'].map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-300">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-500/20 text-brand-300"><Check className="h-3 w-3" /></span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="p-7 sm:p-10">
            <div className="lg:hidden">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-ink-950"><Bot className="h-5 w-5" /></span>
                <span className="font-semibold text-white">MineBotPanel</span>
              </Link>
            </div>
            <h1 className="mt-8 text-2xl font-semibold text-white lg:mt-0">Buat akun baru</h1>
            <p className="mt-2 text-sm text-slate-500">Sudah punya akun? <Link href="/login" className="font-medium text-brand-300 hover:text-brand-200">Masuk</Link></p>

            <form onSubmit={(event) => void submit(event)} className="mt-8 space-y-5">
              {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}
              <Field label="Nama lengkap" hint="Minimal 3 karakter.">
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    required
                    minLength={3}
                    maxLength={40}
                    autoComplete="name"
                    placeholder="Nama Anda"
                    className="pl-10"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
              </Field>
              <Field label="Email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nama@email.com"
                    className="pl-10"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </Field>
              <Field label="Password" hint="Minimal 8 karakter.">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="px-10"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              <Field label="Konfirmasi password">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="pl-10"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </div>
              </Field>
              <Button type="submit" loading={submitting} className="w-full">
                Daftar & masuk
              </Button>
            </form>
            <p className="mt-6 text-center text-xs leading-relaxed text-slate-600">
              Dengan mendaftar, Anda menyetujui penggunaan panel untuk kebutuhan pribadi maupun komunitas.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
