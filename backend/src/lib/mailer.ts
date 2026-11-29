import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env';

type MailPayload = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type OtpEmailInput = {
  title: string;
  intro: string;
  preheader: string;
  code: string;
  ignoreText: string;
};

let transporter: nodemailer.Transporter | null = null;

/**
 * Batasi waktu koneksi SMTP. Tanpa ini, request register bisa menunggu
 * hingga timeout bawaan nodemailer (menit) saat SMTP tidak reachable.
 * Bisa diatur lewat SMTP_TIMEOUT_MS (default 8000 ms).
 */
const smtpTimeoutMs = env.smtpTimeoutMs;

function hasSmtpConfig(): boolean {
  return Boolean(env.smtpHost && env.smtpFrom);
}

/** Alamat pengirim aktif: Resend dipakai bila API key tersedia. */
function fromAddress(): string {
  return env.resendApiKey && env.resendFrom ? env.resendFrom : env.smtpFrom;
}

/** Domain pengirim dipakai untuk Message-ID agar selaras dengan SPF/DKIM. */
function fromDomain(): string {
  const address = fromAddress().match(/<([^>]+)>/)?.[1] || fromAddress();
  return address.split('@')[1]?.trim() || 'localhost';
}

/** Kirim lewat HTTPS (port 443), cocok untuk Railway/Render/Fly yang memblokir SMTP. */
async function sendViaResend(payload: MailPayload, headers: Record<string, string>): Promise<void> {
  const response = await fetch(env.resendApiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: fromAddress(),
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      headers
    }),
    signal: AbortSignal.timeout(smtpTimeoutMs)
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Resend API ${response.status}: ${detail.slice(0, 300)}`);
  }
}

function getTransporter(): nodemailer.Transporter {
  if (transporter) return transporter;
  const dkim =
    env.smtpDkimDomain && env.smtpDkimSelector && env.smtpDkimPrivateKey
      ? {
          domainName: env.smtpDkimDomain,
          keySelector: env.smtpDkimSelector,
          // Private key di .env biasanya ditulis dengan "\n" literal.
          privateKey: env.smtpDkimPrivateKey.replace(/\\n/g, '\n')
        }
      : undefined;

  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    connectionTimeout: smtpTimeoutMs,
    greetingTimeout: smtpTimeoutMs,
    socketTimeout: smtpTimeoutMs,
    auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    dkim
  });
  return transporter;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendMail(payload: MailPayload): Promise<void> {
  // Header transaksional: menekan auto-reply dan membantu filter email
  // mengklasifikasikan pesan sebagai notifikasi, bukan promosi/spam.
  const headers: Record<string, string> = {
    'Auto-Submitted': 'auto-generated',
    'X-Auto-Response-Suppress': 'All',
    'X-Entity-Ref-ID': crypto.randomUUID()
  };
  if (env.mailUnsubscribeUrl) {
    headers['List-Unsubscribe'] = `<${env.mailUnsubscribeUrl}>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }

  if (env.resendApiKey) {
    await sendViaResend(payload, headers);
    return;
  }

  if (!hasSmtpConfig()) {
    console.log(`[mail] SMTP belum dikonfigurasi. Simulasi kirim email ke ${payload.to}`);
    console.log(`[mail] Subject: ${payload.subject}`);
    console.log(`[mail] Text:\n${payload.text}`);
    return;
  }

  await getTransporter().sendMail({
    from: fromAddress(),
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
    headers,
    // Message-ID memakai domain pengirim, bukan hostname mesin (localhost).
    messageId: `<${crypto.randomUUID()}@${fromDomain()}>`,
    encoding: 'utf-8'
  });
}

function renderOtpEmail(input: OtpEmailInput): { text: string; html: string } {
  const expiry = `Kode ini berlaku selama ${env.otpExpiresMinutes} menit.`;
  const appName = escapeHtml(env.appName);

  const text = [
    input.preheader,
    '',
    input.intro,
    `Kode OTP Anda: ${input.code}`,
    '',
    expiry,
    input.ignoreText,
    '',
    `Email ini dikirim otomatis oleh ${env.appName}. Jangan membalas email ini.`
  ].join('\n');

  const html = `
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">
      ${escapeHtml(input.preheader)}
    </div>
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:560px;margin:0 auto;padding:24px">
      <h2 style="margin:0 0 12px;font-size:24px;">${escapeHtml(input.title)}</h2>
      <p style="margin:0 0 16px;">${escapeHtml(input.intro)}</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 20px;border-radius:12px;background:#f1f5f9;display:inline-block;">
        ${escapeHtml(input.code)}
      </div>
      <p style="margin:16px 0 8px;">Kode ini berlaku selama <strong>${env.otpExpiresMinutes} menit</strong>.</p>
      <p style="margin:0;color:#475569;font-size:14px;">${escapeHtml(input.ignoreText)}</p>
      <hr style="border:0;border-top:1px solid #e2e8f0;margin:24px 0 12px" />
      <p style="margin:0;color:#64748b;font-size:12px;">
        Email ini dikirim otomatis oleh ${appName}. Mohon jangan membalas email ini.
      </p>
    </div>
  `;

  return { text, html };
}

export async function sendVerificationOtpEmail(email: string, code: string): Promise<void> {
  const subject = `${env.appName} - Kode Verifikasi Email`;
  const { text, html } = renderOtpEmail({
    title: `Verifikasi Email ${env.appName}`,
    intro: 'Gunakan kode OTP berikut untuk menyelesaikan pendaftaran akun Anda:',
    preheader: `Kode verifikasi email Anda: ${code}. Berlaku ${env.otpExpiresMinutes} menit.`,
    code,
    ignoreText: 'Jika Anda tidak merasa mendaftar, abaikan email ini.'
  });

  await sendMail({ to: email, subject, text, html });
}

export async function sendPasswordResetOtpEmail(email: string, code: string): Promise<void> {
  const subject = `${env.appName} - Kode Reset Kata Sandi`;
  const { text, html } = renderOtpEmail({
    title: `Reset Kata Sandi ${env.appName}`,
    intro: 'Gunakan kode OTP berikut untuk memverifikasi permintaan reset kata sandi Anda:',
    preheader: `Kode reset kata sandi Anda: ${code}. Berlaku ${env.otpExpiresMinutes} menit.`,
    code,
    ignoreText: 'Jika Anda tidak meminta reset kata sandi, abaikan email ini.'
  });

  await sendMail({ to: email, subject, text, html });
}

export interface LoginApprovalEmailInput {
  ip: string;
  userAgent: string | null;
  approveUrl: string;
  denyUrl: string;
  expiresInMinutes: number;
}

export async function sendLoginApprovalEmail(email: string, input: LoginApprovalEmailInput): Promise<void> {
  const subject = `${env.appName} - Persetujuan login dari IP baru`;
  const intro =
    `Ada upaya login atau akses ke akun Anda dari IP ${input.ip} yang belum ada dalam daftar IP diizinkan. ` +
    `Permintaan ini tidak diblokir otomatis — Anda yang menentukan.`;
  const device = input.userAgent ? `Perangkat: ${input.userAgent}` : 'Perangkat: tidak diketahui';
  const validity = `Permintaan ini berlaku selama ${input.expiresInMinutes} menit. Jika Anda tidak mengenali akses ini, tolak dan sesi akun akan dicabut.`;

  const text = [
    intro,
    device,
    '',
    `Setujui: ${input.approveUrl}`,
    `Tolak: ${input.denyUrl}`,
    '',
    validity,
    '',
    `Email ini dikirim otomatis oleh ${env.appName}. Jangan membalas email ini.`
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:560px;margin:0 auto;padding:24px">
      <h2 style="margin:0 0 12px;font-size:22px;">Persetujuan Login ${escapeHtml(env.appName)}</h2>
      <p style="margin:0 0 12px;">${escapeHtml(intro)}</p>
      <p style="margin:0 0 20px;color:#475569;font-size:14px;">${escapeHtml(device)}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px">
        <a href="${escapeHtml(input.approveUrl)}" style="background:#16a34a;color:#fff;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:700;">Setujui Akses</a>
        <a href="${escapeHtml(input.denyUrl)}" style="background:#e2e8f0;color:#0f172a;text-decoration:none;padding:11px 18px;border-radius:10px;font-weight:700;">Tolak Akses</a>
      </div>
      <p style="margin:0;color:#475569;font-size:14px;">${escapeHtml(validity)}</p>
      <hr style="border:0;border-top:1px solid #e2e8f0;margin:24px 0 12px" />
      <p style="margin:0;color:#64748b;font-size:12px;">Email ini dikirim otomatis oleh ${escapeHtml(env.appName)}. Mohon jangan membalas email ini.</p>
    </div>
  `;

  await sendMail({ to: email, subject, text, html });
}

/**
 * Kirim notifikasi persetujuan tanpa mem-blok endpoint. Link tetap valid
 * karena token sudah tersimpan (terenkripsi) di database sebelum kirim.
 */
export function dispatchLoginApprovalEmail(email: string, input: LoginApprovalEmailInput): void {
  void sendLoginApprovalEmail(email, input).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[mail] Gagal mengirim notifikasi persetujuan login ke ${email}: ${message}`);
  });
}

/**
 * Kirim OTP tanpa mem-blok response API. Kode OTP sudah tersimpan lebih dulu,
 * jadi user bisa langsung melihat form verifikasi walaupun SMTP sedang lambat.
 * Kegagalan kirim-email hanya dicatat di log; user bisa meminta kirim ulang.
 */
export function dispatchOtpEmail(
  email: string,
  code: string,
  purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET' = 'EMAIL_VERIFICATION'
): void {
  const delivery =
    purpose === 'PASSWORD_RESET' ? sendPasswordResetOtpEmail(email, code) : sendVerificationOtpEmail(email, code);
  void delivery.catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    const errorCode = (error as NodeJS.ErrnoException).code;
    console.error(
      `[mail] Gagal mengirim OTP (${purpose}) ke ${email}: ${errorCode ? `[${errorCode}] ` : ''}${message}`
    );

    const isConnectionError = ['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED'].includes(errorCode || '');
    if (isConnectionError && !env.resendApiKey) {
      console.error(
        '[mail] Port SMTP (25/465/587) tidak bisa dijangkau dari runtime ini. ' +
          'Di Railway/Render/Fly paket gratis port SMTP diblokir. Isi RESEND_API_KEY dan RESEND_FROM ' +
          'di environment variable agar OTP dikirim lewat HTTPS port 443, lalu redeploy.'
      );
    }

    if (env.otpLogOnSmtpError) {
      console.warn(`[mail] OTP fallback (${purpose}) untuk ${email}: ${code}`);
    }
  });
}
