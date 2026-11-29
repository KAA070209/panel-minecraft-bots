import crypto from 'node:crypto';
import { env } from '../config/env';
import { store } from '../db/store';
import { badRequest, conflict, forbidden, notFound } from './errors';
import { decryptSecret, encryptSecret } from './crypto';
import { isIpAllowed, normalizeIpEntry } from './ip';
import { dispatchLoginApprovalEmail } from './mailer';
import { realtime } from '../realtime/ws';
import type { LoginApprovalRecord, LoginApprovalView, UserRecord } from '../types';

export type LoginApprovalAction = 'APPROVE' | 'DENY';
export type LoginApprovalDecisionSource = 'EMAIL' | 'DASHBOARD';
export type LoginApprovalReason = 'LOGIN' | 'SESSION';

const STATUS_RESOLVED = ['APPROVED', 'DENIED', 'CONSUMED', 'EXPIRED'] as const;

function hashApprovalToken(token: string): string {
  return crypto.createHash('sha256').update(`${token}:${env.jwtSecret}`).digest('hex');
}

export function isApprovalExpired(record: LoginApprovalRecord): boolean {
  return new Date(record.expiresAt).getTime() <= Date.now();
}

export function loginApprovalView(record: LoginApprovalRecord): LoginApprovalView {
  return {
    id: record.id,
    ip: record.ip,
    userAgent: record.userAgent,
    reason: record.reason,
    status: record.status,
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
    resolvedAt: record.resolvedAt
  };
}

function notifyOwner(user: UserRecord, record: LoginApprovalRecord, token: string | null): void {
  // Notifikasi realtime: langsung muncul di dashboard/HP yang sedang login.
  realtime.broadcast(user.id, 'login:approval', loginApprovalView(record));

  // Email: satu-satunya kanal yang sampai ke HP/laptop walau dashboard tertutup.
  // Notifikasi keamanan tetap dikirim meski preferensi notifikasi bot dimatikan.
  if (!token) return;
  const baseUrl = `${env.frontendUrl.replace(/\/$/, '')}/login-approval?token=${encodeURIComponent(token)}`;
  dispatchLoginApprovalEmail(user.email, {
    ip: record.ip,
    userAgent: record.userAgent,
    approveUrl: baseUrl,
    denyUrl: `${baseUrl}&decision=deny`,
    expiresInMinutes: env.loginApprovalExpiresMinutes
  });
}

/**
 * Buat (atau pakai ulang) permintaan persetujuan untuk IP yang belum
 * diwhitelist. Dipanggil saat login maupun saat sesi aktif dipakai dari IP
 * baru, sehingga akses tidak langsung diblokir.
 */
export async function requestLoginApproval(
  user: UserRecord,
  rawIp: string,
  userAgent: string | null,
  reason: LoginApprovalReason
): Promise<LoginApprovalRecord | null> {
  const ip = normalizeIpEntry(rawIp);
  if (isIpAllowed(user.allowedIps, ip)) return null;

  const now = new Date().toISOString();
  const active = await store.listActiveLoginApprovals(user.id);
  for (const stale of active) {
    if (isApprovalExpired(stale)) await store.updateLoginApproval(stale.id, { status: 'EXPIRED' });
  }

  const fresh = active.filter((item) => !isApprovalExpired(item));
  const existing = fresh.find((item) => item.ip === ip);
  if (existing) {
    const lastNotified = Date.parse(existing.notifiedAt || existing.createdAt);
    const cooldownMs = env.loginApprovalResendCooldownSeconds * 1000;
    if (Number.isFinite(lastNotified) && Date.now() - lastNotified >= cooldownMs) {
      const token = existing.tokenCipher ? decryptSecret(existing.tokenCipher) : null;
      await store.updateLoginApproval(existing.id, { notified_at: now });
      notifyOwner(user, { ...existing, notifiedAt: now }, token);
    }
    return existing;
  }
  if (fresh.length >= env.loginApprovalMaxPending) return null;

  const token = crypto.randomBytes(32).toString('base64url');
  const record = await store.createLoginApproval({
    userId: user.id,
    ip,
    userAgent: userAgent ? userAgent.slice(0, 300) : null,
    reason,
    tokenHash: hashApprovalToken(token),
    tokenCipher: encryptSecret(token),
    expiresAt: new Date(Date.now() + env.loginApprovalExpiresMinutes * 60_000).toISOString(),
    notifiedAt: now
  });
  notifyOwner(user, record, token);
  await store.addSystemLog('INFO', `Menunggu persetujuan akses dari IP ${ip}`, {
    userId: user.id,
    approvalId: record.id,
    reason
  });
  return record;
}

async function decide(
  record: LoginApprovalRecord,
  action: LoginApprovalAction,
  source: LoginApprovalDecisionSource
): Promise<LoginApprovalView> {
  if (STATUS_RESOLVED.includes(record.status as (typeof STATUS_RESOLVED)[number])) {
    throw conflict('Permintaan persetujuan sudah diproses', 'APPROVAL_ALREADY_RESOLVED');
  }
  if (isApprovalExpired(record)) {
    await store.updateLoginApproval(record.id, { status: 'EXPIRED' });
    throw badRequest('Permintaan persetujuan sudah kedaluwarsa', 'APPROVAL_EXPIRED');
  }

  const status = action === 'APPROVE' ? 'APPROVED' : 'DENIED';
  const resolved = await store.updateLoginApproval(record.id, {
    status,
    resolved_at: new Date().toISOString(),
    resolved_by: source
  });
  if (!resolved) throw notFound('Permintaan tidak ditemukan', 'APPROVAL_NOT_FOUND');

  if (action === 'APPROVE') {
    const user = await store.findUserById(record.userId);
    if (user && !isIpAllowed(user.allowedIps, record.ip)) {
      await store.updateUser(user.id, { allowedIps: [...user.allowedIps, normalizeIpEntry(record.ip)] });
    }
    await store.addSystemLog('INFO', `Akses dari IP ${record.ip} disetujui${source === 'EMAIL' ? ' lewat email' : ''}`, {
      userId: record.userId,
      approvalId: record.id
    });
  } else {
    await store.addSystemLog('WARN', `Akses dari IP ${record.ip} ditolak; semua sesi dicabut`, {
      userId: record.userId,
      approvalId: record.id
    });
  }

  realtime.broadcast(record.userId, 'login:approval:resolved', { id: record.id, status, ip: record.ip });
  if (action === 'DENY') {
    await store.invalidateUserSessions(record.userId);
    realtime.closeUser(record.userId);
  }
  return loginApprovalView(resolved);
}

export async function decideLoginApprovalByToken(
  token: string,
  action: LoginApprovalAction
): Promise<LoginApprovalView> {
  const record = await store.findLoginApprovalByTokenHash(hashApprovalToken(token));
  if (!record) throw badRequest('Tautan persetujuan tidak valid', 'INVALID_APPROVAL_TOKEN');
  return decide(record, action, 'EMAIL');
}

export async function decideLoginApprovalById(
  id: string,
  userId: string,
  action: LoginApprovalAction
): Promise<LoginApprovalView> {
  const record = await store.findLoginApprovalById(id);
  if (!record || record.userId !== userId) throw notFound('Permintaan tidak ditemukan', 'APPROVAL_NOT_FOUND');
  return decide(record, action, 'DASHBOARD');
}

/** Info permintaan lewat token email (untuk halaman persetujuan). */
export async function getLoginApprovalByToken(token: string): Promise<LoginApprovalView> {
  const record = await store.findLoginApprovalByTokenHash(hashApprovalToken(token));
  if (!record) throw badRequest('Tautan persetujuan tidak valid', 'INVALID_APPROVAL_TOKEN');
  return loginApprovalView(record);
}

export async function getLoginApprovalById(id: string): Promise<LoginApprovalView> {
  const record = await store.findLoginApprovalById(id);
  if (!record) throw notFound('Permintaan tidak ditemukan', 'APPROVAL_NOT_FOUND');
  return loginApprovalView(record);
}

export async function listPendingLoginApprovals(userId: string): Promise<LoginApprovalView[]> {
  const records = await store.listPendingLoginApprovals(userId);
  return records.map(loginApprovalView);
}

/**
 * Dipakai `/login` setelah user menekan Setujui: tiket persetujuan dikonsumsi
 * sekali, sehingga tidak bisa dipakai berulang kali oleh IP yang sama.
 */
export async function consumeApprovedLogin(input: {
  approvalId: string;
  userId: string;
  ip: string;
}): Promise<void> {
  const record = await store.findLoginApprovalById(input.approvalId);
  if (!record || record.userId !== input.userId || record.ip !== normalizeIpEntry(input.ip)) {
    throw forbidden('Persetujuan login tidak cocok dengan akun/IP ini', 'APPROVAL_INVALID');
  }
  if (record.status !== 'APPROVED' || isApprovalExpired(record)) {
    throw forbidden('Persetujuan login belum diberikan atau sudah kedaluwarsa', 'APPROVAL_INVALID');
  }
  await store.updateLoginApproval(record.id, { status: 'CONSUMED' });
}
