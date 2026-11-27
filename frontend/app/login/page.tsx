'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bot, Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { Button, Card, Field, Input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const { login, user, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, user, router]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      const next = new URLSearchParams(window.location.search).get('next');
      router.replace(next && next.startsWith('/') ? next : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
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
              <h2 className="mt-16 text-3xl font-bold leading-tight text-white">Selamat datang kembali, pengelola bot.</h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-400">
                Masuk untuk mengelola bot Minecraft Anda, memantau konsol langsung, dan menjaga server tetap aktif.
              </p>
            </div>
            <div className="space-y-4">
              {[
                { icon: ShieldCheck, text: 'Sesi aman dengan cookie httpOnly' },
                { icon: Sparkles, text: 'Dashboard modern dan responsif' },
                { icon: Bot, text: 'Kontrol bot tanpa terminal' }
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-3 text-sm text-slate-300">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-brand-300"><item.icon className="h-4 w-4" /></span>
                  {item.text}
                </div>
              ))}
            </div>
          </div>

          <div className="p-7 sm:p-10">
            <div className="lg:hidden">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-ink-950"><Bot className="h-5 w-5" /></span>
                <span className="font-semibold text-white">MineBotPanel</span>
              </Link>
            </div>
            <h1 className="mt-8 text-2xl font-semibold text-white lg:mt-0">Masuk ke akun Anda</h1>
            <p className="mt-2 text-sm text-slate-500">Belum punya akun? <Link href="/register" className="font-medium text-brand-300 hover:text-brand-200">Daftar gratis</Link></p>

            <form onSubmit={(event) => void submit(event)} className="mt-8 space-y-5">
              {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}
              <Field label="Email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="nama@email.com"
                    className="pl-10"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </Field>
              <Field label="Password">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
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
              <Button type="submit" loading={submitting} className="w-full">
                Masuk
              </Button>
            </form>

            <Card className="mt-8 border-white/5 bg-white/[0.02] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Akun demo</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => fillDemo('demo@minebotpanel.local', 'Demo12345')}
                  className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-left text-xs text-slate-300 transition hover:border-brand-400/40 hover:text-white"
                >
                  <span className="font-semibold text-brand-300">User</span><br />demo@minebotpanel.local
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('admin@minebotpanel.local', 'Admin12345')}
                  className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-left text-xs text-slate-300 transition hover:border-brand-400/40 hover:text-white"
                >
                  <span className="font-semibold text-violet-300">Admin</span><br />admin@minebotpanel.local
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-600">Klik untuk mengisi kredensial otomatis.</p>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
