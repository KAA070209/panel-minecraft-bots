import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');
const rootDir = path.resolve(backendDir, '..');
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(backendDir, '.env') });

const host = process.env.SMTP_HOST || '';
const port = Number(process.env.SMTP_PORT || 587);
const rawSecure = (process.env.SMTP_SECURE || 'false').toLowerCase();
const secure = ['1', 'true', 'yes', 'on'].includes(rawSecure);
const timeout = Number(process.env.SMTP_TIMEOUT_MS || 8000);
const hasAuth = Boolean(process.env.SMTP_USER);

if (process.env.RESEND_API_KEY) {
  console.log('RESEND_API_KEY terdeteksi: email dikirim lewat HTTPS API, bukan SMTP.');
  console.log(`Resend from: ${process.env.RESEND_FROM || '(belum diisi)'}`);
  console.log('SMTP check dilewati.');
  process.exit(0);
}

if (!host) {
  console.error('SMTP_HOST masih kosong. OTP hanya akan dicetak di log backend (mode simulasi).');
  process.exit(1);
}

console.log(`Menguji SMTP ${host}:${port} (secure=${secure}, timeout=${timeout}ms, auth=${hasAuth})`);

const transport = nodemailer.createTransport({
  host,
  port,
  secure,
  connectionTimeout: timeout,
  greetingTimeout: timeout,
  socketTimeout: timeout,
  auth: hasAuth ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
});

try {
  await transport.verify();
  console.log('SMTP OK: koneksi dan autentikasi berhasil.');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const errorCode = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  console.error(`SMTP gagal: ${errorCode ? `[${errorCode}] ` : ''}${message}`);
  console.error('Cek: host/port, SMTP_SECURE (587=false, 465=true), app password, dan izin outbound hosting.');
  process.exitCode = 1;
} finally {
  transport.close();
}
