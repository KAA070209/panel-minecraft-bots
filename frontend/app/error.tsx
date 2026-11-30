'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

/**
 * Jaring pengaman UI: error runtime di halaman (misalnya DOM yang diubah
 * penerjemah browser) tidak boleh menyisakan layar putih.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { language } = useLanguage();

  useEffect(() => {
    console.error('Kesalahan aplikasi:', error);
  }, [error]);

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute left-1/2 top-[-14%] -z-10 h-[420px] w-[640px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[130px]" />
      <div className="w-full max-w-[440px] rounded-2xl border border-white/[0.08] bg-[#0c1219]/95 px-6 py-8 text-center shadow-[0_30px_90px_-45px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:px-8">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/25 bg-amber-500/10 text-amber-300">
          <TriangleAlert className="h-7 w-7" strokeWidth={1.7} />
        </span>

        <h1 className="mt-5 text-[22px] font-bold leading-tight tracking-tight text-white sm:text-2xl">
          {language === 'id' ? 'Halaman gagal dimuat' : 'This page failed to load'}
        </h1>
        <p className="mx-auto mt-2.5 max-w-[355px] text-[13px] leading-relaxed text-slate-400">
          {language === 'id'
            ? 'Terjadi gangguan saat memuat halaman ini. Coba lagi, atau muat ulang halaman.'
            : 'Something interrupted while loading this page. Try again, or reload the page.'}
        </p>

        <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-400/30 bg-brand-500/15 text-[12px] font-semibold text-brand-200 transition hover:bg-brand-500/25"
          >
            <RotateCcw className="h-4 w-4" /> {language === 'id' ? 'Coba lagi' : 'Try again'}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-[12px] font-medium text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
          >
            {language === 'id' ? 'Muat ulang' : 'Reload'}
          </button>
        </div>

        <Link
          href="/"
          className="mt-6 inline-flex text-[12px] font-semibold text-brand-300 transition hover:text-brand-200"
        >
          {language === 'id' ? 'Kembali ke beranda' : 'Back to home'}
        </Link>

        {error.digest ? (
          <p className="mt-4 font-mono text-[10px] text-slate-600">Ref: {error.digest}</p>
        ) : null}
      </div>
    </main>
  );
}
