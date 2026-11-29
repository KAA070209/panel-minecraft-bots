import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { store } from '../db/store';
import { forbidden, unauthorized } from './errors';
import { getClientIp, isIpAllowed } from './ip';
import { requestLoginApproval } from './loginApproval';
import { publicUser } from './views';
import type { AuthedRequest, PublicUser } from '../types';

interface TokenPayload extends jwt.JwtPayload {
  sub: string;
  role: string;
  /** Versi sesi user saat token dibuat; berubah setiap logout. */
  sv?: number;
}

export function signToken(userId: string, role: string, sessionVersion = 0): string {
  return jwt.sign({ sub: userId, role, sv: sessionVersion }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn
  } as jwt.SignOptions);
}

/** Token lama (tanpa klaim sv) dianggap versi 0 untuk kompatibilitas. */
export function isSessionValid(payload: TokenPayload, sessionVersion: number): boolean {
  return Number(payload.sv ?? 0) === sessionVersion;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, env.jwtSecret) as TokenPayload;
  } catch {
    return null;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function tokenFromRequest(req: Request): string | null {
  const cookieToken = parseCookies(req.headers.cookie)[env.cookieName];
  if (cookieToken) return cookieToken;
  const header = String(req.headers.authorization || '');
  if (/^bearer\s+/i.test(header)) return header.replace(/^bearer\s+/i, '').trim();
  return null;
}

function authCookieOptions(): { httpOnly: boolean; sameSite: 'none' | 'lax'; secure: boolean; path: string } {
  return {
    httpOnly: true,
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    secure: env.nodeEnv === 'production',
    path: '/'
  };
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(env.cookieName, token, {
    ...authCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export function clearAuthCookie(res: Response): void {
  // Atribut harus sama dengan cookie saat dibuat agar browser benar-benar
  // menghapus cookie lintas origin (SameSite=None; Secure di production).
  res.clearCookie(env.cookieName, authCookieOptions());
}

export async function requireAuth(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = tokenFromRequest(req);
    if (!token) throw unauthorized();
    const payload = verifyToken(token);
    if (!payload?.sub) throw unauthorized('Session tidak valid', 'INVALID_SESSION');
    const user = await store.findUserById(payload.sub);
    if (!user) throw unauthorized('User tidak ditemukan', 'INVALID_SESSION');
    if (!isSessionValid(payload, user.sessionVersion)) {
      throw unauthorized('Sesi sudah berakhir. Silakan login lagi.', 'SESSION_ENDED');
    }
    if (!user.active) throw forbidden('Akun dinonaktifkan', 'ACCOUNT_DISABLED');
    if (!user.emailVerified) throw forbidden('Email belum diverifikasi', 'EMAIL_NOT_VERIFIED');
    const clientIp = getClientIp(req);
    if (!isIpAllowed(user.allowedIps, clientIp)) {
      // IP baru tidak langsung mem-blok akses. Kirim permintaan persetujuan
      // (email + dashboard) dan tetap layani request ini.
      void requestLoginApproval(user, clientIp, req.headers['user-agent'] || null, 'SESSION').catch(
        (error: unknown) => console.error('[auth] gagal membuat permintaan persetujuan IP:', error)
      );
    }
    req.user = publicUser(user);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req: AuthedRequest, _res: Response, next: NextFunction): void {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'ADMIN') return next(forbidden('Hanya admin yang bisa mengakses halaman ini'));
  next();
}

export function userFromRequest(req: Request): PublicUser | null {
  return (req as AuthedRequest).user || null;
}
