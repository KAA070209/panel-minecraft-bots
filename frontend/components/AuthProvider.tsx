'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AuthLoadingScreen } from '@/components/AuthLoadingScreen';
import { useLanguage } from '@/components/LanguageProvider';
import { api, ApiError } from '@/lib/api';
import type { User } from '@/lib/types';

export interface RegisterResult {
  verificationRequired: true;
  email: string;
  expiresInMinutes: number;
  /** Email OTP dikirim di background agar response register tidak menunggu SMTP. */
  emailDelivery?: 'queued' | 'sent';
}

export interface LoginApprovalRequired {
  status: 'APPROVAL_REQUIRED';
  approval: {
    id: string;
    ip: string;
    userAgent: string | null;
    reason: 'LOGIN' | 'SESSION';
    status: string;
    expiresAt: string;
    createdAt: string;
    resolvedAt: string | null;
  };
  message: string;
}

export type LoginResult = { user: User } | LoginApprovalRequired;

export function isApprovalRequired(result: LoginResult): result is LoginApprovalRequired {
  return (result as LoginApprovalRequired).status === 'APPROVAL_REQUIRED';
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<User | null>;
  login: (email: string, password: string, approvalId?: string) => Promise<LoginResult>;
  register: (input: { name: string; email: string; password: string; confirmPassword: string }) => Promise<RegisterResult>;
  verifyEmail: (input: { email: string; code: string }) => Promise<User>;
  resendVerification: (email: string) => Promise<{ ok: boolean; expiresInMinutes?: number; alreadyVerified?: boolean }>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
  /** Navigasi yang menampilkan loading screen sampai halaman tujuan siap. */
  navigate: (path: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PROTECTED_PREFIXES = ['/dashboard', '/admin'];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language } = useLanguage();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const targetPath = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ user: User }>('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    // Back/forward dari cache browser (bfcache) atau pindah tab bisa membawa
    // state lama. Cek ulang sesi agar dashboard tidak tampil setelah logout.
    const revalidate = () => {
      if (document.visibilityState !== 'visible') return;
      setLoading(true);
      void refresh();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) revalidate();
    };
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', revalidate);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', revalidate);
    };
  }, [refresh]);

  const navigate = useCallback(
    (path: string) => {
      targetPath.current = path.split('?')[0] || '/';
      setRedirecting(true);
      router.replace(path);
    },
    [router]
  );

  useEffect(() => {
    if (!redirecting || pathname !== targetPath.current) return;
    const id = window.setTimeout(() => {
      setRedirecting(false);
      targetPath.current = null;
    }, 450);
    return () => window.clearTimeout(id);
  }, [pathname, redirecting]);

  useEffect(() => {
    if (!redirecting) return;
    // Pengaman: jangan biarkan loading screen mengunci UI bila navigasi gagal.
    const id = window.setTimeout(() => {
      setRedirecting(false);
      targetPath.current = null;
    }, 12_000);
    return () => window.clearTimeout(id);
  }, [redirecting]);

  const login = useCallback(async (email: string, password: string, approvalId?: string) => {
    const data = await api<{ user: User } | LoginApprovalRequired>('/api/auth/login', {
      method: 'POST',
      body: approvalId ? { email, password, approvalId } : { email, password }
    });
    if (isApprovalRequired(data)) return data;
    setUser(data.user);
    return { user: data.user };
  }, []);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; confirmPassword: string }) => {
      const data = await api<RegisterResult>('/api/auth/register', { method: 'POST', body: input });
      return data;
    },
    []
  );

  const verifyEmail = useCallback(async (input: { email: string; code: string }) => {
    const data = await api<{ user: User }>('/api/auth/verify-email', { method: 'POST', body: input });
    setUser(data.user);
    return data.user;
  }, []);

  const resendVerification = useCallback(async (email: string) => {
    return api<{ ok: boolean; expiresInMinutes?: number; alreadyVerified?: boolean }>(
      '/api/auth/resend-verification',
      { method: 'POST', body: { email } }
    );
  }, []);

  const logout = useCallback(async () => {
    // Jangan hapus state lokal jika request gagal: cookie bisa masih hidup.
    await api('/api/auth/logout', { method: 'POST' });
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, refresh, login, register, verifyEmail, resendVerification, logout, setUser, navigate }),
    [user, loading, refresh, login, register, verifyEmail, resendVerification, logout, navigate]
  );

  const showLoading = redirecting || (loading && isProtectedPath(pathname));
  const loadingLabel = redirecting
    ? language === 'id'
      ? 'Membuka panel...'
      : 'Opening your panel...'
    : language === 'id'
      ? 'Memeriksa sesi login...'
      : 'Checking your session...';

  return (
    <AuthContext.Provider value={value}>
      {children}
      {showLoading ? <AuthLoadingScreen label={loadingLabel} /> : null}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return context;
}
