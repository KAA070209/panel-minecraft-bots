'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Globe2, Pickaxe } from 'lucide-react';
import { t, type LandingLanguage } from '@/components/landing/copy';

interface LegalShellProps {
  language: LandingLanguage;
  onLanguageChange: (language: LandingLanguage) => void;
  kicker: string;
  title: string;
  description: string;
  updatedAt: string;
  children: ReactNode;
}

export function LegalShell({
  language,
  onLanguageChange,
  kicker,
  title,
  description,
  updatedAt,
  children
}: LegalShellProps) {
  const [langOpen, setLangOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#04090a] text-slate-100">
      <div className="pointer-events-none fixed inset-0 landing-grid opacity-45" aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 landing-dots opacity-15" aria-hidden="true" />
      <div className="pointer-events-none fixed -left-24 top-[-10%] h-[480px] w-[480px] rounded-full bg-mint-500/[0.09] blur-[130px]" aria-hidden="true" />
      <div className="pointer-events-none fixed -right-24 top-[20%] h-[420px] w-[420px] rounded-full bg-emerald-500/[0.06] blur-[130px]" aria-hidden="true" />

      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled ? 'border-b border-white/[0.07] bg-[#04090a]/85 backdrop-blur-xl' : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint-300 via-mint-400 to-mint-600 text-[#04120b] shadow-mint-sm transition group-hover:shadow-mint">
              <Pickaxe className="h-5 w-5" />
              <span className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/30" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-bold tracking-[0.18em] text-white">MINEBOT</span>
              <span className="mt-1 text-[8px] font-semibold tracking-[0.42em] text-mint-400">PANEL</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <Link href="/" className="hidden text-[13px] text-slate-400 transition hover:text-white sm:inline-flex">
              {t('Kembali ke Beranda', language)}
            </Link>
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangOpen((value) => !value)}
                aria-expanded={langOpen}
                aria-label={t('Pilih bahasa', language)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-mint-400/25 hover:text-white"
              >
                <Globe2 className="h-3.5 w-3.5" /> {language === 'id' ? 'ID' : 'EN'}
                <ChevronDown className={`h-3 w-3 transition ${langOpen ? 'rotate-180' : ''}`} />
              </button>
              {langOpen ? (
                <div className="absolute right-0 mt-2 w-44 animate-fade-in rounded-xl border border-white/[0.08] bg-[#08110f] p-1.5 shadow-panel">
                  {(['id', 'en'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        onLanguageChange(option);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[11px] transition ${
                        language === option ? 'bg-mint-500/10 text-mint-300' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="text-[10px] font-bold tracking-wider text-slate-500">{option.toUpperCase()}</span>
                        {option === 'id' ? t('Indonesia', language) : 'English'}
                      </span>
                      {language === option ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <section className="relative py-16 sm:py-20 lg:py-24">
        <div className="container-page">
          <div className="mx-auto max-w-4xl">
            <p className="landing-kicker">{kicker}</p>
            <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">{title}</h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">{description}</p>
            <p className="mt-5 inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[11px] text-slate-400">
              {t('Terakhir diperbarui', language)}: {updatedAt}
            </p>

            <div className="mt-10 landing-panel p-6 sm:p-8 lg:p-10">
              <div className="space-y-10 text-sm leading-relaxed text-slate-300 sm:text-[15px]">{children}</div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3 text-[12px]">
              <Link href="/privacy" className="rounded-full border border-white/[0.08] bg-white/[0.02] px-4 py-2 text-slate-300 transition hover:border-mint-400/25 hover:text-mint-300">
                {t('Kebijakan Privasi', language)}
              </Link>
              <Link href="/terms" className="rounded-full border border-white/[0.08] bg-white/[0.02] px-4 py-2 text-slate-300 transition hover:border-mint-400/25 hover:text-mint-300">
                {t('Syarat & Ketentuan', language)}
              </Link>
              <Link href="/" className="rounded-full border border-white/[0.08] bg-white/[0.02] px-4 py-2 text-slate-300 transition hover:border-mint-400/25 hover:text-mint-300">
                {t('Kembali ke Beranda', language)}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06]">
        <div className="container-page flex flex-col items-center justify-between gap-3 py-6 text-[11px] text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} MineBotPanel. {t('Seluruh hak cipta dilindungi.', language)}</p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="transition hover:text-slate-300">{t('Privasi', language)}</Link>
            <Link href="/terms" className="transition hover:text-slate-300">{t('Syarat', language)}</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
