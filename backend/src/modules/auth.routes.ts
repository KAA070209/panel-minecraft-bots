import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import type { BotManager } from '../bots/BotManager';
import { env } from '../config/env';
import { store } from '../db/store';
import { clearAuthCookie, requireAuth, setAuthCookie, signToken } from '../lib/auth';
import { asyncHandler, badRequest, conflict, forbidden, notFound, unauthorized } from '../lib/errors';
import { parseBody } from '../lib/http';
import { sendPasswordResetOtpEmail, sendVerificationOtpEmail } from '../lib/mailer';
import { publicUser } from '../lib/views';
import {
  forgotPasswordSchema,
  loginSchema,
  passwordSchema,
  profileSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyPasswordResetSchema
} from '../lib/validation';
import type { AuthedRequest, EmailVerificationOtpRecord, UserRecord } from '../types';

const OTP_LENGTH = 6;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60_000;

function generateOtpCode(): string {
  return String(crypto.randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
}

/** Sisa tunggu (detik) sebelum OTP baru boleh diminta. */
function otpCooldownRemaining(latest: EmailVerificationOtpRecord | null): number {
  if (!latest) return 0;
  const elapsed = Date.now() - new Date(latest.createdAt).getTime();
  return Math.max(0, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000));
}

function hashOtp(email: string, code: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET'): string {
  return crypto.createHash('sha256').update(`${email}:${code}:${purpose}:${env.jwtSecret}`).digest('hex');
}

function matchesOtp(
  otp: EmailVerificationOtpRecord,
  email: string,
  code: string,
  purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET'
): boolean {
  const actual = Buffer.from(otp.codeHash);
  const expected = Buffer.from(hashOtp(email, code, purpose));
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/**
 * Token sekali pakai untuk tahap reset kata sandi. Tidak memakai JWT session
 * agar tidak memberikan akses login, dan tidak bisa dipakai ulang setelah
 * password berubah (passwordVersion tidak lagi cocok).
 */
interface PasswordResetTokenPayload {
  purpose: 'PASSWORD_RESET';
  userId: string;
  email: string;
  otpId: string;
  passwordVersion: string;
  iat: number;
  exp: number;
}

const PASSWORD_RESET_TOKEN_TTL_MS = env.otpExpiresMinutes * 60_000;

function passwordVersion(user: UserRecord): string {
  return crypto.createHash('sha256').update(user.passwordHash).digest('hex').slice(0, 16);
}

function signPasswordResetToken(payload: PasswordResetTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', env.jwtSecret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function verifyPasswordResetToken(token: string): PasswordResetTokenPayload | null {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expectedSignature = crypto.createHmac('sha256', env.jwtSecret).update(body).digest('base64url');
  const actual = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<PasswordResetTokenPayload>;
    if (
      payload.purpose !== 'PASSWORD_RESET' ||
      typeof payload.userId !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.otpId !== 'string' ||
      typeof payload.passwordVersion !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp < Date.now()
    ) {
      return null;
    }
    return payload as PasswordResetTokenPayload;
  } catch {
    return null;
  }
}

async function issueVerificationOtp(
  userId: string,
  email: string,
  purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' = 'EMAIL_VERIFICATION'
): Promise<void> {
  await store.invalidateEmailVerificationOtps(userId, purpose);
  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + env.otpExpiresMinutes * 60_000).toISOString();
  await store.createEmailVerificationOtp({
    userId,
    email,
    codeHash: hashOtp(email.toLowerCase(), code, purpose),
    purpose,
    expiresAt
  });
  if (purpose === 'PASSWORD_RESET') {
    await sendPasswordResetOtpEmail(email, code);
  } else {
    await sendVerificationOtpEmail(email, code);
  }
}

export function createAuthRoutes(manager: BotManager): Router {
  const router = Router();

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const input = parseBody(registerSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const existing = await store.findUserByEmail(normalizedEmail);

      if (existing?.emailVerified) {
        throw conflict('Email sudah terdaftar', 'EMAIL_TAKEN');
      }

      let user = existing;
      if (user && !user.emailVerified) {
        const updated = await store.updateUser(user.id, {
          name: input.name,
          email: normalizedEmail,
          password_hash: await bcrypt.hash(input.password, 10)
        });
        if (!updated) throw notFound('User tidak ditemukan');
        user = updated;
      } else {
        user = await store.createUser({
          name: input.name,
          email: normalizedEmail,
          passwordHash: await bcrypt.hash(input.password, 10),
          emailVerified: false,
          emailVerifiedAt: null
        });
        await store.createWorker({
          userId: user.id,
          name: `Worker ${user.name}`,
          maxBots: user.botLimit,
          status: 'OFFLINE'
        });
      }

      await issueVerificationOtp(user.id, normalizedEmail);
      await store.addSystemLog('INFO', `User mendaftar dan menunggu verifikasi email: ${normalizedEmail}`, {
        userId: user.id
      });

      res.status(201).json({
        ok: true,
        verificationRequired: true,
        email: normalizedEmail,
        expiresInMinutes: env.otpExpiresMinutes
      });
    })
  );

  router.post(
    '/verify-email',
    asyncHandler(async (req, res) => {
      const input = parseBody(verifyEmailSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const user = await store.findUserByEmail(normalizedEmail);
      if (!user) throw badRequest('Kode OTP tidak valid atau sudah kedaluwarsa', 'INVALID_OTP');

      if (user.emailVerified) {
        const token = signToken(user.id, user.role);
        setAuthCookie(res, token);
        return res.json({ user: publicUser(user), token, verified: true });
      }

      const otp = await store.getLatestEmailVerificationOtp(user.id);
      if (!otp || otp.consumedAt) {
        throw badRequest('Kode OTP tidak valid atau sudah kedaluwarsa', 'INVALID_OTP');
      }
      if (new Date(otp.expiresAt).getTime() < Date.now()) {
        throw badRequest('Kode OTP sudah kedaluwarsa. Silakan minta kode baru.', 'OTP_EXPIRED');
      }
      if (otp.attempts >= OTP_MAX_ATTEMPTS) {
        throw badRequest('Terlalu banyak percobaan OTP. Silakan minta kode baru.', 'OTP_TOO_MANY_ATTEMPTS');
      }

      if (!matchesOtp(otp, normalizedEmail, input.code, 'EMAIL_VERIFICATION')) {
        await store.incrementEmailVerificationOtpAttempts(otp.id);
        throw badRequest('Kode OTP salah', 'INVALID_OTP');
      }

      await store.consumeEmailVerificationOtp(otp.id);
      await store.invalidateEmailVerificationOtps(user.id);
      const verifiedUser = await store.updateUser(user.id, {
        email_verified: 1,
        email_verified_at: new Date().toISOString()
      });
      if (!verifiedUser) throw notFound('User tidak ditemukan');

      const token = signToken(verifiedUser.id, verifiedUser.role);
      setAuthCookie(res, token);
      await store.addSystemLog('INFO', `User berhasil verifikasi email: ${verifiedUser.email}`, {
        userId: verifiedUser.id
      });

      res.json({ user: publicUser(verifiedUser), token, verified: true });
    })
  );

  router.post(
    '/resend-verification',
    asyncHandler(async (req, res) => {
      const input = parseBody(resendVerificationSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const user = await store.findUserByEmail(normalizedEmail);
      if (!user) throw notFound('Email tidak ditemukan', 'EMAIL_NOT_FOUND');
      if (user.emailVerified) {
        return res.json({ ok: true, alreadyVerified: true });
      }

      const latest = await store.getLatestEmailVerificationOtp(user.id);
      const retryAfterSeconds = otpCooldownRemaining(latest);
      if (retryAfterSeconds > 0) {
        throw badRequest(
          `Kode OTP sudah dikirim. Coba lagi dalam ${retryAfterSeconds} detik.`,
          'OTP_RESEND_COOLDOWN',
          retryAfterSeconds
        );
      }

      await issueVerificationOtp(user.id, normalizedEmail);
      res.json({ ok: true, expiresInMinutes: env.otpExpiresMinutes });
    })
  );

  router.post(
    '/forgot-password',
    asyncHandler(async (req, res) => {
      const input = parseBody(forgotPasswordSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const user = await store.findUserByEmail(normalizedEmail);

      if (user) {
        const latest = await store.getLatestEmailVerificationOtp(user.id, 'PASSWORD_RESET');
        const retryAfterSeconds = otpCooldownRemaining(latest);
        if (retryAfterSeconds > 0) {
          throw badRequest(
            `Kode OTP sudah dikirim. Coba lagi dalam ${retryAfterSeconds} detik.`,
            'OTP_RESEND_COOLDOWN',
            retryAfterSeconds
          );
        }
        await issueVerificationOtp(user.id, normalizedEmail, 'PASSWORD_RESET');
      }

      res.json({
        ok: true,
        message: 'Jika email terdaftar, kode OTP reset kata sandi telah dikirim.'
      });
    })
  );

  router.post(
    '/verify-password-reset-otp',
    asyncHandler(async (req, res) => {
      const input = parseBody(verifyPasswordResetSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const user = await store.findUserByEmail(normalizedEmail);
      if (!user) throw badRequest('Kode OTP tidak valid atau sudah kedaluwarsa', 'INVALID_OTP');

      const otp = await store.getLatestEmailVerificationOtp(user.id, 'PASSWORD_RESET');
      if (!otp || otp.consumedAt) {
        throw badRequest('Kode OTP tidak valid atau sudah kedaluwarsa', 'INVALID_OTP');
      }
      if (new Date(otp.expiresAt).getTime() < Date.now()) {
        throw badRequest('Kode OTP sudah kedaluwarsa. Silakan minta kode baru.', 'OTP_EXPIRED');
      }
      if (otp.attempts >= OTP_MAX_ATTEMPTS) {
        throw badRequest('Terlalu banyak percobaan OTP. Silakan minta kode baru.', 'OTP_TOO_MANY_ATTEMPTS');
      }
      if (!matchesOtp(otp, normalizedEmail, input.code, 'PASSWORD_RESET')) {
        await store.incrementEmailVerificationOtpAttempts(otp.id);
        throw badRequest('Kode OTP salah', 'INVALID_OTP');
      }

      // OTP dipakai sekali untuk membuktikan verifikasi, lalu ditukar dengan
      // token reset berumur pendek yang dipakai pada langkah password baru.
      await store.consumeEmailVerificationOtp(otp.id);
      await store.invalidateEmailVerificationOtps(user.id, 'PASSWORD_RESET');
      await store.addSystemLog('INFO', `OTP reset kata sandi terverifikasi: ${user.email}`, {
        userId: user.id
      });

      const now = Date.now();
      const resetToken = signPasswordResetToken({
        purpose: 'PASSWORD_RESET',
        userId: user.id,
        email: user.email,
        otpId: otp.id,
        passwordVersion: passwordVersion(user),
        iat: now,
        exp: now + PASSWORD_RESET_TOKEN_TTL_MS
      });

      res.json({ ok: true, resetToken, expiresInMinutes: env.otpExpiresMinutes });
    })
  );

  router.post(
    '/reset-password',
    asyncHandler(async (req, res) => {
      const input = parseBody(resetPasswordSchema, req.body);
      const payload = verifyPasswordResetToken(input.resetToken);
      if (!payload) {
        throw badRequest(
          'Token reset kata sandi tidak valid atau sudah kedaluwarsa. Minta kode OTP baru.',
          'INVALID_RESET_TOKEN'
        );
      }

      const user = await store.findUserById(payload.userId);
      if (!user || user.email !== payload.email || passwordVersion(user) !== payload.passwordVersion) {
        throw badRequest('Token reset kata sandi sudah tidak berlaku. Minta kode OTP baru.', 'INVALID_RESET_TOKEN');
      }

      await store.updateUser(user.id, {
        password_hash: await bcrypt.hash(input.newPassword, 10),
        email_verified: 1,
        email_verified_at: user.emailVerifiedAt || new Date().toISOString()
      });
      await store.addSystemLog('INFO', `Kata sandi berhasil direset: ${user.email}`, { userId: user.id });

      res.json({ ok: true, message: 'Kata sandi berhasil direset. Silakan login.' });
    })
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const input = parseBody(loginSchema, req.body);
      const user = await store.findUserByEmail(input.email);
      if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
        throw unauthorized('Email atau password salah', 'INVALID_CREDENTIALS');
      }
      if (!user.emailVerified) {
        throw forbidden('Email belum diverifikasi. Silakan masukkan kode OTP.', 'EMAIL_NOT_VERIFIED');
      }
      if (!user.active) throw badRequest('Akun dinonaktifkan', 'ACCOUNT_DISABLED');
      const token = signToken(user.id, user.role);
      setAuthCookie(res, token);
      res.json({ user: publicUser(user), token });
    })
  );

  router.post('/logout', (_req, res) => {
    clearAuthCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  router.patch(
    '/profile',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(profileSchema, req.body);
      const user = await store.updateUser(req.user!.id, input as Record<string, unknown>);
      if (!user) throw notFound('User tidak ditemukan');
      res.json({ user: publicUser(user) });
    })
  );

  router.post(
    '/password',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(passwordSchema, req.body);
      const current = await store.findUserById(req.user!.id);
      if (!current || !(await bcrypt.compare(input.currentPassword, current.passwordHash))) {
        throw badRequest('Password lama salah', 'INVALID_PASSWORD');
      }
      await store.updateUser(current.id, { password_hash: await bcrypt.hash(input.newPassword, 10) });
      res.json({ ok: true });
    })
  );

  router.delete(
    '/account',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const userId = req.user!.id;
      for (const bot of await store.listBots(userId)) {
        try {
          await manager.stop(bot.id, 'akun dihapus');
        } catch {
          // bot mungkin sudah mati; tetap lanjut penghapusan
        }
      }
      await store.deleteUser(userId);
      clearAuthCookie(res);
      res.json({ ok: true });
    })
  );

  return router;
}
