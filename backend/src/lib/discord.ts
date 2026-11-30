import crypto from 'node:crypto';
import type { Request, Response } from 'express';

type FetchResponse = Awaited<ReturnType<typeof fetch>>;
import { env } from '../config/env';
import { parseCookies } from './auth';
import { badRequest, HttpError } from './errors';

const DISCORD_API = 'https://discord.com/api';
const STATE_COOKIE = 'mbp_discord_state';
const PENDING_COOKIE = 'mbp_discord_pending';
const OAUTH_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

type CookiePurpose = 'oauth' | 'pending';

export interface DiscordProfile {
  id: string;
  email: string;
  username: string;
  displayName: string;
}

interface OAuthState {
  state: string;
  codeVerifier: string;
  next: string;
}

/** Kode error yang aman ditaruh di URL (tanpa detail token/profile). */
export type DiscordErrorCode =
  | 'DISCORD_NOT_CONFIGURED'
  | 'DISCORD_INVALID_STATE'
  | 'DISCORD_OAUTH_FAILED'
  | 'DISCORD_EMAIL_NOT_VERIFIED'
  | 'DISCORD_ALREADY_LINKED'
  | 'ACCOUNT_DISABLED'
  | 'INTERNAL';

function cookieOptions(): { httpOnly: boolean; sameSite: 'none' | 'lax'; secure: boolean; path: string } {
  return {
    httpOnly: true,
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    secure: env.nodeEnv === 'production',
    path: '/'
  };
}

/** Payload cookie ditandatangani agar tidak bisa dibuat/diubah dari browser. */
function signPayload(purpose: CookiePurpose, data: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify({ purpose, data, exp: Date.now() + OAUTH_TTL_MS })).toString('base64url');
  const signature = crypto.createHmac('sha256', env.jwtSecret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function readPayload<T>(raw: string | undefined, purpose: CookiePurpose): T | null {
  if (!raw) return null;
  const [body, signature] = raw.split('.');
  if (!body || !signature) return null;
  const expected = Buffer.from(crypto.createHmac('sha256', env.jwtSecret).update(body).digest('base64url'));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      purpose?: string;
      data?: T;
      exp?: number;
    };
    if (payload.purpose !== purpose || !payload.data || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload.data;
  } catch {
    return null;
  }
}

export function frontendAuthUrl(status: 'success' | 'approval', options: { approvalId?: string; next?: string } = {}): string {
  const url = new URL('/auth/discord', env.frontendUrl);
  url.searchParams.set('status', status);
  if (options.approvalId) url.searchParams.set('approvalId', options.approvalId);
  if (options.next) url.searchParams.set('next', options.next);
  return url.toString();
}

export function frontendDiscordErrorUrl(code: DiscordErrorCode): string {
  const url = new URL('/login', env.frontendUrl);
  url.searchParams.set('discord_error', code);
  return url.toString();
}

export function errorCodeOf(error: unknown): DiscordErrorCode {
  if (error instanceof HttpError) {
    const allowed: DiscordErrorCode[] = [
      'DISCORD_NOT_CONFIGURED',
      'DISCORD_INVALID_STATE',
      'DISCORD_OAUTH_FAILED',
      'DISCORD_EMAIL_NOT_VERIFIED',
      'DISCORD_ALREADY_LINKED',
      'ACCOUNT_DISABLED'
    ];
    return allowed.includes(error.code as DiscordErrorCode) ? (error.code as DiscordErrorCode) : 'DISCORD_OAUTH_FAILED';
  }
  return 'INTERNAL';
}

export function safeNextPath(value: unknown): string {
  const next = typeof value === 'string' ? value : '';
  return next.startsWith('/') && !next.startsWith('//') ? next : '';
}

/**
 * Buat URL otorisasi Discord + cookie state (CSRF) dan PKCE verifier.
 * Mengembalikan null bila kredensial OAuth belum dikonfigurasi.
 */
export function createDiscordLogin(res: Response, next: string): string | null {
  if (!env.discordEnabled) return null;
  const state = crypto.randomBytes(24).toString('base64url');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  res.cookie(STATE_COOKIE, signPayload('oauth', { state, codeVerifier, next } satisfies OAuthState), {
    ...cookieOptions(),
    maxAge: OAUTH_TTL_MS
  });

  const url = new URL(`${DISCORD_API}/oauth2/authorize`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', env.discordClientId);
  url.searchParams.set('redirect_uri', env.discordRedirectUri);
  url.searchParams.set('scope', 'identify email');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export function consumeOAuthState(req: Request, res: Response, state: string): OAuthState | null {
  const stored = readPayload<OAuthState>(parseCookies(req.headers.cookie)[STATE_COOKIE], 'oauth');
  res.clearCookie(STATE_COOKIE, cookieOptions());
  if (!stored || !stored.state || stored.state !== state || !stored.codeVerifier) return null;
  return stored;
}

export function setDiscordPending(res: Response, userId: string): void {
  res.cookie(PENDING_COOKIE, signPayload('pending', { userId }), { ...cookieOptions(), maxAge: OAUTH_TTL_MS });
}

export function consumeDiscordPending(req: Request, res: Response): string | null {
  const stored = readPayload<{ userId: string }>(parseCookies(req.headers.cookie)[PENDING_COOKIE], 'pending');
  res.clearCookie(PENDING_COOKIE, cookieOptions());
  return stored?.userId || null;
}

/** Tukar authorization code menjadi profil Discord. Email harus terverifikasi. */
export async function fetchDiscordProfile(code: string, codeVerifier: string): Promise<DiscordProfile> {
  if (!env.discordEnabled) throw badRequest('Login Discord belum dikonfigurasi.', 'DISCORD_NOT_CONFIGURED');

  let tokenResponse: FetchResponse;
  try {
    tokenResponse = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.discordClientId,
        client_secret: env.discordClientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: env.discordRedirectUri,
        code_verifier: codeVerifier
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch {
    throw badRequest('Tidak dapat menghubungi Discord. Coba lagi nanti.', 'DISCORD_OAUTH_FAILED');
  }
  if (!tokenResponse.ok) {
    throw badRequest('Kode login Discord tidak valid atau sudah dipakai.', 'DISCORD_OAUTH_FAILED');
  }
  const tokenData = (await tokenResponse.json().catch(() => ({}))) as { access_token?: string };
  if (!tokenData.access_token) {
    throw badRequest('Discord tidak memberikan token akses.', 'DISCORD_OAUTH_FAILED');
  }

  let profileResponse: FetchResponse;
  try {
    profileResponse = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch {
    throw badRequest('Tidak dapat mengambil profil Discord. Coba lagi nanti.', 'DISCORD_OAUTH_FAILED');
  }
  if (!profileResponse.ok) {
    throw badRequest('Profil Discord tidak dapat diakses.', 'DISCORD_OAUTH_FAILED');
  }
  const profile = (await profileResponse.json().catch(() => ({}))) as {
    id?: string;
    username?: string;
    global_name?: string | null;
    email?: string;
    verified?: boolean;
  };

  if (!profile.id || !/^\d{5,}$/.test(profile.id) || !profile.email || profile.verified !== true) {
    throw badRequest('Email Discord harus terverifikasi sebelum dipakai untuk login.', 'DISCORD_EMAIL_NOT_VERIFIED');
  }

  const username = String(profile.username || `discord${profile.id}`).trim();
  let displayName = String(profile.global_name || username).trim().slice(0, 40);
  if (displayName.length < 3) displayName = `Discord ${username}`.slice(0, 40);

  return {
    id: profile.id,
    email: profile.email.toLowerCase(),
    username,
    displayName
  };
}
