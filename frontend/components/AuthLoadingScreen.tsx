'use client';

import { useEffect, useState } from 'react';
import { Bot, Loader2 } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

const STEPS: Record<'id' | 'en', string[]> = {
  id: ['Memverifikasi sesi Anda...', 'Menyiapkan dashboard...', 'Menghubungkan bot Anda...'],
  en: ['Verifying your session...', 'Preparing your dashboard...', 'Connecting your bots...']
};

/**
 * Loading screen penuh yang dipakai saat sesi dicek, saat berpindah dari
 * halaman auth ke panel, atau saat form auth menunggu response backend.
 * Komponen ini sengaja tidak punya timer selesai: pemanggil yang memutuskan
 * kapan loading ditutup (yaitu saat request backend benar-benar selesai).
 */
export function AuthLoadingScreen({
  label,
  steps: customSteps,
  slowHint
}: {
  label?: string;
  steps?: string[];
  slowHint?: string;
}) {
  const { language } = useLanguage();
  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState(false);
  // `customSteps` memakai konstanta module-level agar referensinya stabil.
  const steps = customSteps?.length ? customSteps : STEPS[language];

  useEffect(() => {
    const cycle = window.setInterval(() => setStep((value) => (value + 1) % steps.length), 1300);
    // Railway_free/hobby bisa cold start; beri tahu user kalau request lama.
    const warmup = window.setTimeout(() => setSlow(true), 8000);
    return () => {
      window.clearInterval(cycle);
      window.clearTimeout(warmup);
    };
  }, [steps.length]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-950 px-6"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute left-1/2 top-[-18%] h-[460px] w-[680px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[130px]" />
      <div className="relative w-full max-w-sm text-center animate-fade-in">
        <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-3xl border border-brand-400/25 bg-brand-500/10 shadow-glow">
          <span className="absolute inset-0 animate-ping-slow rounded-3xl border border-brand-400/30" />
          <Bot className="h-9 w-9 text-brand-300" strokeWidth={1.6} />
        </div>

        <p className="mt-7 text-lg font-semibold tracking-tight text-white">
          {label ?? (language === 'id' ? 'Menyiapkan panel...' : 'Preparing your panel...')}
        </p>
        <div className="mt-3 flex h-5 items-center justify-center gap-2 text-[12px] text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-400" />
          <span key={step} className="animate-fade-in">{steps[step]}</span>
        </div>
        <div className="mx-auto mt-6 h-1 w-56 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full w-1/3 animate-shimmer rounded-full bg-gradient-to-r from-transparent via-brand-400 to-transparent" />
        </div>
        {slow ? (
          <p className="mx-auto mt-5 max-w-[280px] text-[11px] leading-relaxed text-slate-500">
            {slowHint ??
              (language === 'id'
                ? 'Server sedang bangun dari idle. Ini bisa memakan beberapa detik.'
                : 'The server is waking up from idle. This may take a few seconds.')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
