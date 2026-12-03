'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bot,
  ChevronRight,
  Clock3,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Server,
  Settings,
  ShieldCheck,
  UserRound,
  X,
  Zap
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { AnnouncementListener } from '@/components/AnnouncementListener';
import { LiveClock } from '@/components/Live';
import { LoginApprovalNotice } from '@/components/LoginApprovalNotice';
import { planLabel } from '@/lib/plans';
import { cn } from '@/lib/utils';

function getNavigation(language: 'id' | 'en') {
  return [
    { href: '/dashboard', label: language === 'id' ? 'Dashboard' : 'Dashboard', icon: LayoutDashboard },
    { href: '/dashboard/bots', label: language === 'id' ? 'Bot Saya' : 'My Bots', icon: Bot },
    { href: '/dashboard/servers', label: language === 'id' ? 'Server' : 'Servers', icon: Server },
    { href: '/dashboard/plans', label: language === 'id' ? 'Paket' : 'Plans', icon: Package },
    { href: '/dashboard/settings', label: language === 'id' ? 'Pengaturan' : 'Settings', icon: Settings },
    { href: '/dashboard/profile', label: language === 'id' ? 'Profil' : 'Profile', icon: UserRound }
  ];
}

function pageTitle(pathname: string, language: 'id' | 'en'): string {
  if (pathname.startsWith('/admin')) return 'Admin Panel';
  if (pathname.includes('/plans')) return language === 'id' ? 'Paket' : 'Plans';
  if (pathname === '/dashboard/bots/console') return language === 'id' ? 'Kontrol Semua Bot' : 'Control All Bots';
  if (pathname.includes('/console')) return language === 'id' ? 'Konsol Bot' : 'Bot Console';
  if (pathname.includes('/bots/create')) return language === 'id' ? 'Buat Bot' : 'Create Bot';
  if (pathname.includes('/bots/')) return language === 'id' ? 'Detail Bot' : 'Bot Detail';
  if (pathname.includes('/bots')) return language === 'id' ? 'Bot Saya' : 'My Bots';
  if (pathname.includes('/servers')) return language === 'id' ? 'Server Tersimpan' : 'Saved Servers';
  if (pathname.includes('/settings')) return language === 'id' ? 'Pengaturan' : 'Settings';
  if (pathname.includes('/profile')) return language === 'id' ? 'Profil' : 'Profile';
  return 'Dashboard';
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, navigate } = useAuth();
  const { language, setLanguage } = useLanguage();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  // Guard dilakukan di client karena cookie sesi httpOnly milik backend tidak
  // dikirim ke origin frontend saat keduanya beda domain (mis. dua service Railway).
  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate('/login');
      return;
    }
    if (pathname.startsWith('/admin') && user.role !== 'ADMIN') {
      navigate('/dashboard');
      return;
    }
    if (!user.planSelected && pathname !== '/dashboard/plans') {
      navigate(`/dashboard/plans?next=${encodeURIComponent(pathname)}`);
    }
  }, [loading, user, pathname, navigate]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Loading screen full-page ditampilkan AuthProvider untuk rute terlindungi.
  if (loading || !user) return null;

  const links = [...getNavigation(language)];
  if (user.role === 'ADMIN') links.push({ href: '/admin', label: 'Admin Panel', icon: ShieldCheck });

  const doLogout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
      navigate('/login');
    } catch {
      setLogoutError(language === 'id' ? 'Gagal keluar. Coba lagi.' : 'Could not sign out. Try again.');
      setLoggingOut(false);
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col border-r border-white/10 bg-ink-900/80">
      <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
        <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-ink-950 shadow-glow"><Bot className="h-5 w-5" /></span>
          <span className="font-semibold tracking-tight text-white">MineBotPanel</span>
        </Link>
        <button
          type="button"
          className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label={language === 'id' ? 'Tutup menu' : 'Close menu'}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="label-muted mb-3 px-3">{language === 'id' ? 'Menu utama' : 'Main menu'}</p>
        {links.map((item) => {
          const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                active
                  ? 'bg-brand-500/15 font-medium text-brand-300 ring-1 ring-brand-500/20'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              )}
            >
              <item.icon className="h-[18px] w-[18px]" />
              {item.label}
              {active ? <ChevronRight className="ml-auto h-4 w-4" /> : null}
            </Link>
          );
        })}
      </nav>

      <a
        href={process.env.NEXT_PUBLIC_WHATSAPP_URL || 'https://wa.me/6281285554702'}
        target="_blank"
        rel="noopener noreferrer"
        className="mx-3 mb-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-200 transition hover:bg-emerald-500/20"
      >
        <MessageCircle className="h-4 w-4" />
        {language === 'id' ? 'Butuh bantuan? WhatsApp' : 'Need help? WhatsApp'}
      </a>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-500/20 text-sm font-semibold text-brand-300">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">
              <Zap className="h-3 w-3 text-brand-400" /> {planLabel(user.plan)} · {user.botLimit} bot
            </span>
            <button
              type="button"
              onClick={() => void doLogout()}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" /> {language === 'id' ? 'Keluar' : 'Log out'}
            </button>
          </div>
          {logoutError ? <p className="mt-2 text-[11px] text-rose-300">{logoutError}</p> : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <LoginApprovalNotice />
      <AnnouncementListener />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={() => setMobileOpen(false)} aria-label={language === 'id' ? 'Tutup menu' : 'Close menu'} />
          <div className="relative w-72 max-w-[85vw] animate-slide-in-left">{sidebar}</div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-white/10 bg-ink-950/80 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
          <button
            type="button"
            className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label={language === 'id' ? 'Buka menu' : 'Open menu'}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">MineBotPanel /</p>
            <h2 className="truncate text-sm font-semibold text-white">{pageTitle(pathname, language)}</h2>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setLanguage(language === 'id' ? 'en' : 'id')}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-brand-400/30 hover:text-white sm:px-3"
              aria-label={language === 'id' ? 'Ganti bahasa' : 'Change language'}
            >
              <Globe2 className="h-3.5 w-3.5 text-brand-400" />
              <span className="hidden sm:inline">{language.toUpperCase()}</span>
            </button>
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-300 tabular-nums sm:inline-flex">
              <Clock3 className="h-3.5 w-3.5 text-brand-400" />
              <LiveClock className="font-medium text-slate-200" />
            </span>
            <span className="hidden items-center gap-2 rounded-full border border-brand-400/20 bg-brand-500/10 px-3 py-1.5 text-xs text-brand-300 lg:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-brand-400" /> {language === 'id' ? 'Panel aktif' : 'Panel active'}
            </span>
            <Link href="/dashboard/profile" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-500/20 text-sm font-semibold text-brand-300 ring-1 ring-brand-500/25 transition hover:ring-brand-400/40">
              {user.name.slice(0, 1).toUpperCase()}
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-7 sm:px-6 lg:py-9">
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
