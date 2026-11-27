'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bot,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Server,
  Settings,
  ShieldCheck,
  UserRound,
  X,
  Zap
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';

const navigation = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/dashboard/bots', label: 'Bot Saya', icon: Bot },
  { href: '/dashboard/servers', label: 'Server', icon: Server },
  { href: '/dashboard/settings', label: 'Pengaturan', icon: Settings },
  { href: '/dashboard/profile', label: 'Profil', icon: UserRound }
];

function pageTitle(pathname: string): string {
  if (pathname.startsWith('/admin')) return 'Admin Panel';
  if (pathname.includes('/console')) return 'Konsol Bot';
  if (pathname.includes('/bots/create')) return 'Buat Bot';
  if (pathname.includes('/bots/')) return 'Detail Bot';
  if (pathname.includes('/bots')) return 'Bot Saya';
  if (pathname.includes('/servers')) return 'Server Tersimpan';
  if (pathname.includes('/settings')) return 'Pengaturan';
  if (pathname.includes('/profile')) return 'Profil';
  return 'Dashboard';
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (loading) return <Spinner label="Menyiapkan dashboard..." />;
  if (!user) return null;

  const links = [...navigation];
  if (user.role === 'ADMIN') links.push({ href: '/admin', label: 'Admin Panel', icon: ShieldCheck });

  const doLogout = async () => {
    setLoggingOut(true);
    await logout();
    router.replace('/login');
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
          className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="label-muted mb-3 px-3">Menu utama</p>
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
              <Zap className="h-3 w-3 text-brand-400" /> {user.plan}
            </span>
            <button
              type="button"
              onClick={() => void doLogout()}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Keluar
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} aria-label="Tutup menu" />
          <div className="relative w-72 max-w-[85vw]">{sidebar}</div>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/10 bg-ink-950/80 px-4 backdrop-blur-xl sm:px-6">
          <button
            type="button"
            className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">MineBotPanel /</p>
            <h2 className="truncate text-sm font-semibold text-white">{pageTitle(pathname)}</h2>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-brand-400/20 bg-brand-500/10 px-3 py-1.5 text-xs text-brand-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-brand-400" /> Panel aktif
            </span>
            <Link href="/dashboard/profile" className="grid h-9 w-9 place-items-center rounded-full bg-brand-500/20 text-sm font-semibold text-brand-300 ring-1 ring-brand-500/25">
              {user.name.slice(0, 1).toUpperCase()}
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-7 sm:px-6 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
