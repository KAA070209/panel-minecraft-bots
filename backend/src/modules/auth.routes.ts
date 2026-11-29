import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import type { BotManager } from '../bots/BotManager';
import { env } from '../config/env';
import { store } from '../db/store';
import { clearAuthCookie, isSessionValid, requireAuth, setAuthCookie, signToken, tokenFromRequest, verifyToken } from '../lib/auth';
import { encryptSecret } from '../lib/crypto';
import { realtime } from '../realtime/ws';
import { asyncHandler, badRequest, conflict, forbidden, notFound, unauthorized } from '../lib/errors';
import { getClientIp, isIpAllowed } from '../lib/ip';
import { parseBody } from '../lib/http';
import {
  consumeApprovedLogin,
  decideLoginApprovalById,
  decideLoginApprovalByToken,
  getLoginApprovalById,
  getLoginApprovalByToken,
  listPendingLoginApprovals,
  loginApprovalView,
  requestLoginApproval
} from '../lib/loginApproval';
import { dispatchOtpEmail } from '../lib/mailer';
import { applyPlanToUser } from '../lib/planActivation';
import { DEFAULT_PLAN } from '../lib/plans';
import { publicUser } from '../lib/views';
import {
  forgotPasswordSchema,
  loginApprovalDecisionSchema,
  loginApprovalIdParamSchema,
  loginApprovalTokenSchema,
  loginApprovalTokenViewSchema,
  loginSchema,
  passwordSchema,
  profileSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyPasswordResetSchema
} from '../lib/validation';
import type { AuthedRequest, PublicUser, UserRecord } from '../types';

const OTP_LENGTH = 6;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60_000;

function generateOtpCode(): string {
  return String(crypto.randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
}

/** Sisa tunggu (detik) sebelum OTP baru boleh diminta. */
function otpCooldownRemaining(latest: { createdAt: string } | null): number {
  if (!latest) return 0;
  const elapsed = Date.now() - new Date(latest.createdAt).getTime();
  return Math.max(0, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000));
}

function hashOtp(email: string, code: string, purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET'): string {
  return crypto.createHash('sha256').update(`${email}:${code}:${purpose}:${env.jwtSecret}`).digest('hex');
}

function matchesOtp(
  codeHash: string,
  email: string,
  code: string,
  purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET'
): boolean {
  const actual = Buffer.from(codeHash);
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

function otpExpiresAt(): string {
  return new Date(Date.now() + env.otpExpiresMinutes * 60_000).toISOString();
}

/**
 * Paket Free diaktifkan otomatis untuk user yang belum mengonfirmasi paket.
 * Kolom `plan` sudah default 'free', tetapi `plan_selected` masih false: tanpa
 * ini user terjebak di halaman pilih paket (kartu Free tampak aktif dan
 * tombolnya disabled, sementara guard dashboard terus mengarahkan ke sana).
 */
async function ensureDefaultPlan(user: UserRecord): Promise<PublicUser> {
  if (user.planSelected) return publicUser(user);
  return (await applyPlanToUser(user, DEFAULT_PLAN, 'otomatis saat login')) ?? publicUser(user);
}

/** OTP untuk user yang sudah ada (reset password / user lama belum verifikasi). */
async function issueVerificationOtp(
  userId: string,
  email: string,
  purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' = 'EMAIL_VERIFICATION'
): Promise<void> {
  await store.invalidateEmailVerificationOtps(userId, purpose);
  const code = generateOtpCode();
  await store.createEmailVerificationOtp({
    userId,
    email,
    codeHash: hashOtp(email.toLowerCase(), code, purpose),
    purpose,
    expiresAt: otpExpiresAt()
  });
  // Email dikirim di background agar endpoint tidak menunggu SMTP.
  dispatchOtpEmail(email, code, purpose);
}

/**
 * OTP untuk pendaftaran baru. Data calon user disimpan di tabel pending,
 * bukan di `users`, sehingga akun belum ada sebelum OTP diverifikasi.
 */
async function issueRegistrationOtp(input: {
  name: string;
  email: string;
  passwordHash: string;
}): Promise<void> {
  const code = generateOtpCode();
  await store.upsertPendingRegistration({
    name: input.name,
    email: input.email,
    passwordHash: input.passwordHash,
    codeHash: hashOtp(input.email.toLowerCase(), code, 'EMAIL_VERIFICATION'),
    expiresAt: otpExpiresAt()
  });
  dispatchOtpEmail(input.email, code, 'EMAIL_VERIFICATION');
}

/** Buat akun final (dan worker miliknya) setelah OTP terverifikasi. */
async function activateRegistration(registration: {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}): Promise<UserRecord> {
  const user = await store.createUser({
    name: registration.name,
    email: registration.email,
    passwordHash: registration.passwordHash,
    emailVerified: true,
    emailVerifiedAt: new Date().toISOString()
  });
  await store.createWorker({
    userId: user.id,
    name: `Worker ${user.name}`,
    maxBots: user.botLimit,
    status: 'OFFLINE'
  });
  await store.deletePendingRegistration(registration.id);
  return user;
}

export function createAuthRoutes(manager: BotManager): Router {
  const router = Router();

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const input = parseBody(registerSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const existing = await store.findUserByEmail(normalizedEmail);
      if (existing) {
        throw conflict(
          existing.emailVerified
            ? 'Email sudah terdaftar'
            : 'Email ini masih menunggu verifikasi. Cek email Anda atau minta kode OTP baru.',
          'EMAIL_TAKEN'
        );
      }

      // Jangan buat user/worker di sini: akun baru dibuat setelah OTP benar.
      await issueRegistrationOtp({
        name: input.name,
        email: normalizedEmail,
        passwordHash: await bcrypt.hash(input.password, 10)
      });

      res.status(201).json({
        ok: true,
        verificationRequired: true,
        email: normalizedEmail,
        expiresInMinutes: env.otpExpiresMinutes,
        emailDelivery: 'queued'
      });
    })
  );

  router.post(
    '/verify-email',
    asyncHandler(async (req, res) => {
      const input = parseBody(verifyEmailSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();

      // Alur baru: akun belum ada sampai kode OTP ini benar.
      const pending = await store.findPendingRegistrationByEmail(normalizedEmail);
      if (pending) {
        if (new Date(pending.expiresAt).getTime() < Date.now()) {
          throw badRequest('Kode OTP sudah kedaluwarsa. Silakan minta kode baru.', 'OTP_EXPIRED');
        }
        if (pending.attempts >= OTP_MAX_ATTEMPTS) {
          throw badRequest('Terlalu banyak percobaan OTP. Silakan minta kode baru.', 'OTP_TOO_MANY_ATTEMPTS');
        }
        if (!matchesOtp(pending.codeHash, normalizedEmail, input.code, 'EMAIL_VERIFICATION')) {
          await store.incrementPendingRegistrationAttempts(pending.id);
          throw badRequest('Kode OTP salah', 'INVALID_OTP');
        }

        const verifiedUser = await activateRegistration(pending);
        const activeUser = await ensureDefaultPlan(verifiedUser);
        const token = signToken(verifiedUser.id, verifiedUser.role, verifiedUser.sessionVersion);
        setAuthCookie(res, token);
        await store.addSystemLog('INFO', `User berhasil verifikasi email: ${verifiedUser.email}`, {
          userId: verifiedUser.id
        });
        return res.json({ user: activeUser, token, verified: true });
      }

      // Kompatibilitas dengan user lama yang dibuat sebelum alur pending.
      const user = await store.findUserByEmail(normalizedEmail);
      if (!user) throw badRequest('Kode OTP tidak valid atau sudah kedaluwarsa', 'INVALID_OTP');
      if (user.emailVerified) {
        // Tidak pernah keluarkan session tanpa OTP, walau email sudah verified.
        throw conflict('Email sudah terverifikasi. Silakan login.', 'ALREADY_VERIFIED');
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

      if (!matchesOtp(otp.codeHash, normalizedEmail, input.code, 'EMAIL_VERIFICATION')) {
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

      const activeUser = await ensureDefaultPlan(verifiedUser);
      const token = signToken(verifiedUser.id, verifiedUser.role, verifiedUser.sessionVersion);
      setAuthCookie(res, token);
      await store.addSystemLog('INFO', `User berhasil verifikasi email: ${verifiedUser.email}`, {
        userId: verifiedUser.id
      });

      res.json({ user: activeUser, token, verified: true });
    })
  );

  router.post(
    '/resend-verification',
    asyncHandler(async (req, res) => {
      const input = parseBody(resendVerificationSchema, req.body);
      const normalizedEmail = input.email.toLowerCase();
      const user = await store.findUserByEmail(normalizedEmail);
      if (user?.emailVerified) {
        return res.json({ ok: true, alreadyVerified: true });
      }

      const pending = await store.findPendingRegistrationByEmail(normalizedEmail);
      if (pending) {
        const retryAfterSeconds = otpCooldownRemaining(pending);
        if (retryAfterSeconds > 0) {
          throw badRequest(
            `Kode OTP sudah dikirim. Coba lagi dalam ${retryAfterSeconds} detik.`,
            'OTP_RESEND_COOLDOWN',
            retryAfterSeconds
          );
        }
        const code = generateOtpCode();
        await store.upsertPendingRegistration({
          name: pending.name,
          email: pending.email,
          passwordHash: pending.passwordHash,
          codeHash: hashOtp(normalizedEmail, code, 'EMAIL_VERIFICATION'),
          expiresAt: otpExpiresAt()
        });
        dispatchOtpEmail(normalizedEmail, code, 'EMAIL_VERIFICATION');
        return res.json({ ok: true, emailDelivery: 'queued', expiresInMinutes: env.otpExpiresMinutes });
      }

      if (!user) throw notFound('Email tidak ditemukan', 'EMAIL_NOT_FOUND');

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
      res.json({ ok: true, emailDelivery: 'queued', expiresInMinutes: env.otpExpiresMinutes });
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
      if (!matchesOtp(otp.codeHash, normalizedEmail, input.code, 'PASSWORD_RESET')) {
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
      const normalizedEmail = input.email.toLowerCase();
      const user = await store.findUserByEmail(normalizedEmail);
      if (!user) {
        // Pendaftaran baru belum membuat user; arahkan ke form OTP.
        const pending = await store.findPendingRegistrationByEmail(normalizedEmail);
        if (pending) {
          throw forbidden('Email belum diverifikasi. Silakan masukkan kode OTP.', 'EMAIL_NOT_VERIFIED');
        }
        throw unauthorized('Email atau password salah', 'INVALID_CREDENTIALS');
      }
      if (!(await bcrypt.compare(input.password, user.passwordHash))) {
        throw unauthorized('Email atau password salah', 'INVALID_CREDENTIALS');
      }
      if (!user.emailVerified) {
        throw forbidden('Email belum diverifikasi. Silakan masukkan kode OTP.', 'EMAIL_NOT_VERIFIED');
      }
      if (!user.active) throw badRequest('Akun dinonaktifkan', 'ACCOUNT_DISABLED');

      const clientIp = getClientIp(req);
      let approvedWithTicket = false;
      if (input.approvalId) {
        // Tiket dari email/dashboard hanya bisa dipakai sekali dan harus
        // cocok dengan akun serta IP yang meminta persetujuan.
        await consumeApprovedLogin({ approvalId: input.approvalId, userId: user.id, ip: clientIp });
        approvedWithTicket = true;
      }
      if (!approvedWithTicket && !isIpAllowed(user.allowedIps, clientIp)) {
        const approval = await requestLoginApproval(user, clientIp, req.headers['user-agent'] || null, 'LOGIN');
        if (approval) {
          return res.status(202).json({
            status: 'APPROVAL_REQUIRED',
            approval: loginApprovalView(approval),
            message: 'Login dari IP baru menunggu persetujuan pemilik akun. Cek email atau dashboard Anda.'
          });
        }
      }

      await store.updateUser(user.id, { lastIp: clientIp });
      await store.assignProxyFromPool(user.id);
      const activeUser = await store.findUserById(user.id);
      if (!activeUser) throw unauthorized('Email atau password salah', 'INVALID_CREDENTIALS');
      const userWithPlan = await ensureDefaultPlan(activeUser);
      const token = signToken(activeUser.id, activeUser.role, activeUser.sessionVersion);
      setAuthCookie(res, token);
      res.json({ user: userWithPlan, token });
    })
  );

  // ---- persetujuan login dari IP baru ------------------------------------
  // Endpoint publik memakai token rahasia dari email; endpoint dashboard
  // memakai sesi login + id permintaan (bukan token).

  router.get(
    '/login-approval/token/view',
    asyncHandler(async (req, res) => {
      const input = parseBody(loginApprovalTokenViewSchema, req.query);
      res.json({ approval: await getLoginApprovalByToken(input.token) });
    })
  );

  router.post(
    '/login-approval/token/decision',
    asyncHandler(async (req, res) => {
      const input = parseBody(loginApprovalTokenSchema, req.body);
      const approval = await decideLoginApprovalByToken(input.token, input.action);
      res.json({ ok: true, approval });
    })
  );

  router.get(
    '/login-approval/:id',
    asyncHandler(async (req, res) => {
      const input = parseBody(loginApprovalIdParamSchema, req.params);
      res.json({ approval: await getLoginApprovalById(input.id) });
    })
  );

  router.get(
    '/login-approvals',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      res.json({ approvals: await listPendingLoginApprovals(req.user!.id) });
    })
  );

  router.post(
    '/login-approvals/:id/decision',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const params = parseBody(loginApprovalIdParamSchema, req.params);
      const input = parseBody(loginApprovalDecisionSchema, req.body);
      const approval = await decideLoginApprovalById(params.id, req.user!.id, input.action);
      res.json({ ok: true, approval });
    })
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      // Cookie dihapus di browser, tetapi JWT juga harus mati di server:
      // tanpa ini token lama masih bisa dipakai lewat back button / Bearer.
      const token = tokenFromRequest(req);
      const payload = token ? verifyToken(token) : null;
      if (payload?.sub) {
        const user = await store.findUserById(payload.sub);
        if (user && isSessionValid(payload, user.sessionVersion)) {
          await store.invalidateUserSessions(user.id);
          realtime.closeUser(user.id);
        }
      }
      clearAuthCookie(res);
      res.json({ ok: true });
    })
  );

  router.get('/ip', (req, res) => {
    res.json({ ip: getClientIp(req) });
  });

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      // Sesi lama yang dibuat sebelum fitur paket tetap mendapat Free otomatis,
      // tanpa perlu user membuka halaman pilih paket dan menekan tombol.
      const user = await store.findUserById(req.user!.id);
      if (!user) throw unauthorized('Sesi tidak valid', 'INVALID_SESSION');
      res.json({ user: await ensureDefaultPlan(user) });
    })
  );

  router.patch(
    '/profile',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(profileSchema, req.body);
      const patch: Record<string, unknown> = { ...input };

      if (input.proxyPassword !== undefined) {
        delete patch.proxyPassword;
        const value = input.proxyPassword;
        patch.proxy_password_cipher = value && String(value).length > 0 ? encryptSecret(String(value)) : null;
      }

      const proxyEnabled = input.proxyEnabled ?? req.user!.proxyEnabled;
      const proxyHost = input.proxyHost !== undefined ? input.proxyHost : req.user!.proxyHost;
      const proxyPort = input.proxyPort !== undefined ? input.proxyPort : req.user!.proxyPort;
      if (proxyEnabled && (!proxyHost || !proxyPort)) {
        throw badRequest('Host dan port proxy wajib diisi saat proxy diaktifkan', 'PROXY_CONFIG_REQUIRED');
      }

      const user = await store.updateUser(req.user!.id, patch);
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
