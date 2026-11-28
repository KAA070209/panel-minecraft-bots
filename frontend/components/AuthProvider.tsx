'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { User } from '@/lib/types';

export interface RegisterResult {
  verificationRequired: true;
  email: string;
  expiresInMinutes: number;
  /** Email OTP dikirim di background agar response register tidak menunggu SMTP. */
  emailDelivery?: 'queued' | 'sent';
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<User | null>;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { name: string; email: string; password: string; confirmPassword: string }) => Promise<RegisterResult>;
  verifyEmail: (input: { email: string; code: string }) => Promise<User>;
  resendVerification: (email: string) => Promise<{ ok: boolean; expiresInMinutes?: number; alreadyVerified?: boolean }>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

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

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    setUser(data.user);
    return data.user;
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
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, refresh, login, register, verifyEmail, resendVerification, logout, setUser }),
    [user, loading, refresh, login, register, verifyEmail, resendVerification, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return context;
}
