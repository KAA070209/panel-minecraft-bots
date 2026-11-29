import net from 'node:net';
import type { IncomingMessage } from 'node:http';
import type { Request } from 'express';
import { env } from '../config/env';

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  // IPv6-mapped IPv4 (::ffff:127.0.0.1)
  const mapped = trimmed.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  return trimmed;
}

function parseForwardedFor(header: string | string[] | undefined): string[] {
  const raw = Array.isArray(header) ? header.join(',') : String(header || '');
  return raw
    .split(',')
    .map((value) => normalizeIp(value))
    .filter(Boolean);
}

/**
 * Ambil IP klien. Untuk HTTP Express, pakai req.ip (sudah hormati trust proxy).
 * Untuk WS upgrade/raw request, fallback ke XFF saat trust proxy aktif.
 */
export function getClientIp(req: Request | IncomingMessage): string {
  const expressIp = (req as Request).ip;
  if (typeof expressIp === 'string' && expressIp) return normalizeIp(expressIp);

  const trustProxy = env.trustProxy;
  const remote = normalizeIp(req.socket?.remoteAddress || '');
  if (trustProxy === false) return remote;

  const forwarded = parseForwardedFor(req.headers['x-forwarded-for']);
  if (forwarded.length > 0) {
    // TRUST_PROXY=1 (default) berarti 1 hop proxy tepercaya; klien ada di kiri.
    // Untuk nilai true/angka/list, ambil nilai XFF paling kiri sebagai fallback aman.
    return forwarded[0];
  }
  return remote;
}

function parseCidr(entry: string): { ip: string; prefix: number; family: 'ipv4' | 'ipv6' } | null {
  const [ipRaw, prefixRaw] = entry.split('/');
  const ip = normalizeIp(ipRaw || '');
  const familyNum = net.isIP(ip);
  if (!familyNum) return null;
  const family = familyNum === 4 ? 'ipv4' : 'ipv6';
  const maxPrefix = family === 'ipv4' ? 32 : 128;
  if (prefixRaw === undefined) return { ip, prefix: maxPrefix, family };
  if (!/^\d+$/.test(prefixRaw)) return null;
  const prefix = Number(prefixRaw);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxPrefix) return null;
  return { ip, prefix, family };
}

export function isValidIpOrCidr(entry: string): boolean {
  return parseCidr(entry) !== null;
}

export function normalizeIpEntry(entry: string): string {
  const parsed = parseCidr(entry);
  if (!parsed) return normalizeIp(entry);
  return parsed.prefix === (parsed.family === 'ipv4' ? 32 : 128) ? parsed.ip : `${parsed.ip}/${parsed.prefix}`;
}

export function isIpAllowed(allowedIps: string[], clientIp: string): boolean {
  if (!Array.isArray(allowedIps) || allowedIps.length === 0) return true;
  const ip = normalizeIp(clientIp);
  const familyNum = net.isIP(ip);
  if (!familyNum) return false;
  const family = familyNum === 4 ? 'ipv4' : 'ipv6';

  const blockList = new net.BlockList();
  for (const entry of allowedIps) {
    const parsed = parseCidr(entry);
    if (!parsed) continue;
    if (parsed.family !== family) continue;
    if (parsed.prefix === (parsed.family === 'ipv4' ? 32 : 128)) {
      blockList.addAddress(parsed.ip, parsed.family);
    } else {
      blockList.addSubnet(parsed.ip, parsed.prefix, parsed.family);
    }
  }

  return blockList.check(ip, family);
}

export function assertIpAllowed(allowedIps: string[], clientIp: string): void {
  if (isIpAllowed(allowedIps, clientIp)) return;
  const error = new Error('Akses dari IP ini tidak diizinkan');
  (error as Error & { status?: number; code?: string }).status = 403;
  (error as Error & { status?: number; code?: string }).code = 'IP_NOT_ALLOWED';
  throw error;
}
