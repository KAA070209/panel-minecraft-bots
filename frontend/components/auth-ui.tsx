'use client';

import Link from 'next/link';
import { Check, Eye, EyeOff, Loader2, Lock, type LucideIcon } from 'lucide-react';
import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import { cn } from '@/lib/utils';

/** Centered single-card shell used by the login and register screens. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-10 sm:py-14">
      <div className="pointer-events-none absolute left-1/2 top-[-14%] -z-10 h-[420px] w-[640px] -translate-x-1/2 rounded-full bg-brand-500/10 blur-[130px]" />
      <div className="w-full max-w-[440px] animate-scale-in">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c1219]/95 px-6 py-8 shadow-[0_30px_90px_-45px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:px-8">
          {children}
        </div>
      </div>
    </main>
  );
}

/** App mark: rounded tile, mint outline icon and a small "online" dot. */
export function AuthLogo({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <Link
      href="/"
      aria-label={label}
      className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-brand-400/20 bg-brand-500/10 text-brand-300 shadow-[0_0_35px_-12px_rgba(16,185,143,0.75)] transition hover:border-brand-400/50"
    >
      <Icon className="h-7 w-7" strokeWidth={1.7} />
      <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-[3px] border-[#0c1219] bg-brand-400" />
    </Link>
  );
}

export function AuthHeading({ title, subtitle }: { title: ReactNode; subtitle: string }) {
  return (
    <div className="mt-5 text-center">
      <h1 className="text-[22px] font-bold leading-tight tracking-tight text-white sm:text-2xl">{title}</h1>
      <p className="mx-auto mt-2.5 max-w-[355px] text-[13px] leading-relaxed text-slate-400">{subtitle}</p>
    </div>
  );
}

export function AuthDivider({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 flex items-center gap-3">
      <span className="h-px flex-1 bg-white/[0.09]" />
      <span className="max-w-full text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">{children}</span>
      <span className="h-px flex-1 bg-white/[0.09]" />
    </div>
  );
}

export function AuthField({
  label,
  aside,
  children,
  uppercase = false,
  className
}: {
  label: string;
  aside?: ReactNode;
  children: ReactNode;
  uppercase?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex min-h-4 items-center justify-between gap-3">
        <label className={cn('text-[11px] font-semibold text-slate-300', uppercase && 'uppercase tracking-wide')}>{label}</label>
        {aside}
      </div>
      {children}
    </div>
  );
}

const inputBase =
  'h-[46px] w-full rounded-xl border border-white/[0.07] bg-[#080d14] px-3.5 text-[13px] text-white placeholder:text-slate-600 outline-none transition focus:border-brand-400/50 focus:ring-2 focus:ring-brand-500/15';

type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  icon?: LucideIcon;
  trailing?: ReactNode;
};

export function AuthInput({ icon: Icon, trailing, className, ...props }: AuthInputProps) {
  return (
    <div className="relative">
      {Icon ? <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /> : null}
      <input className={cn(inputBase, Icon ? 'pl-10' : '', trailing ? 'pr-10' : '', className)} {...props} />
      {trailing}
    </div>
  );
}

export function PasswordInput({ icon: Icon = Lock, ...props }: AuthInputProps) {
  const [visible, setVisible] = useState(false);
  const { language } = useLanguage();
  return (
    <AuthInput
      {...props}
      icon={Icon}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          aria-label={visible ? (language === 'id' ? 'Sembunyikan password' : 'Hide password') : (language === 'id' ? 'Tampilkan password' : 'Show password')}
          onClick={() => setVisible((value) => !value)}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 transition hover:bg-white/5 hover:text-white"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
}

export function AuthCheckbox({
  checked,
  onChange,
  children
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-relaxed text-slate-400">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span className="mt-px grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border border-white/20 bg-white/5 text-transparent transition peer-checked:border-brand-400 peer-checked:bg-brand-500 peer-checked:text-ink-950 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400/40">
        <Check className="h-3 w-3" strokeWidth={3} />
      </span>
      <span>{children}</span>
    </label>
  );
}

export function AuthSubmit({
  loading,
  disabled,
  children
}: {
  loading?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className="mt-1 flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-400 to-brand-600 text-[14px] font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.25)] shadow-[0_16px_40px_-16px_rgba(16,185,143,0.9)] transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </button>
  );
}

export function AuthNotice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2 text-[12px] leading-relaxed',
        tone === 'error' ? 'border-rose-500/25 bg-rose-500/10 text-rose-200' : 'border-sky-500/25 bg-sky-500/10 text-sky-200'
      )}
    >
      {children}
    </div>
  );
}

export function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.92 19.92 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .079.01c.12.099.246.198.373.292a.077.077 0 0 1-.007.127 13.1 13.1 0 0 1-1.872.893.076.076 0 0 0-.042.106c.36.698.873 1.363 1.227 1.994a.077.077 0 0 0 .084.028 19.84 19.84 0 0 0 5.992-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029ZM8.02 15.331c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.956 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.946 2.419-2.157 2.419Z" />
    </svg>
  );
}

export function MinecraftIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 8.5v-4.5h4.5M15.5 4H20v4.5M20 15.5V20h-4.5M8.5 20H4v-4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8" y="8.5" width="2.6" height="2.6" rx="0.3" fill="currentColor" />
      <rect x="13.4" y="8.5" width="2.6" height="2.6" rx="0.3" fill="currentColor" />
      <rect x="9.8" y="13.6" width="4.4" height="3.1" rx="0.3" fill="currentColor" />
    </svg>
  );
}
