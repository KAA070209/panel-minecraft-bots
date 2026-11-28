import crypto from 'node:crypto';
import { env } from '../config/env';

/** Metode pembayaran Duitku V2 yang ditawarkan ke user (kode sesuai dokumentasi Duitku). */
export const DUITKU_PAYMENT_METHODS = [
  { code: 'SP', name: 'ShopeePay QRIS', hint: 'Bayar lewat aplikasi Shopee' },
  { code: 'NQ', name: 'Nobu QRIS', hint: 'Bayar lewat aplikasi Nobu' },
  { code: 'SQ', name: 'Nusapay QRIS', hint: 'Bayar lewat aplikasi Nusapay' },
  { code: 'BC', name: 'BCA Virtual Account', hint: 'Transfer ke nomor VA BCA' },
  { code: 'M2', name: 'Mandiri Virtual Account', hint: 'Transfer ke nomor VA Mandiri' },
  { code: 'I1', name: 'BNI Virtual Account', hint: 'Transfer ke nomor VA BNI' },
  { code: 'BR', name: 'BRI Virtual Account', hint: 'Transfer ke nomor VA BRI' },
  { code: 'OV', name: 'OVO', hint: 'Bayar lewat aplikasi OVO' },
  { code: 'SA', name: 'ShopeePay', hint: 'Bayar lewat aplikasi Shopee' },
  { code: 'DA', name: 'DANA', hint: 'Bayar lewat aplikasi DANA' },
  { code: 'VC', name: 'Kartu Kredit / Debit', hint: 'Visa, MasterCard, JCB' }
] as const;

export type DuitkuPaymentMethod = (typeof DUITKU_PAYMENT_METHODS)[number]['code'];

export interface DuitkuInvoiceInput {
  merchantOrderId: string;
  amount: number;
  paymentMethod: string;
  productDetails: string;
  customerName: string;
  customerEmail: string;
  callbackUrl: string;
  returnUrl: string;
}

export interface DuitkuInvoiceResult {
  reference: string | null;
  paymentUrl: string | null;
  qrString: string | null;
  vaNumber: string | null;
  amount: number;
}

export interface DuitkuTransactionStatus {
  merchantOrderId: string;
  reference: string | null;
  amount: number;
  statusCode: string;
  statusMessage: string;
}

interface DuitkuPaymentFee {
  paymentMethod?: string;
  paymentName?: string;
  paymentImage?: string;
  totalFee?: string;
}

interface DuitkuApiResponse {
  responseCode?: string;
  responseMessage?: string;
  statusCode?: string;
  statusMessage?: string;
  reference?: string;
  paymentUrl?: string;
  qrString?: string;
  vaNumber?: string;
  amount?: string | number;
  merchantOrderId?: string;
  paymentFee?: DuitkuPaymentFee[];
}

export function duitkuEnabled(): boolean {
  return Boolean(env.duitkuMerchantCode && env.duitkuApiKey);
}

export function duitkuBaseUrl(): string {
  return env.duitkuEnv === 'production'
    ? 'https://passport.duitku.com/webapi/api/merchant'
    : 'https://sandbox.duitku.com/webapi/api/merchant';
}

export function isSupportedPaymentMethod(code: string): boolean {
  return DUITKU_PAYMENT_METHODS.some((method) => method.code === code.toUpperCase());
}

/** HMAC SHA256 hex dari gabungan nilai, memakai API key Duitku. */
function signature(parts: string[]): string {
  return crypto.createHmac('sha256', env.duitkuApiKey).update(parts.join('')).digest('hex');
}

function safeEqual(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided.trim().toLowerCase());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function duitkuRequest(path: string, body: Record<string, unknown>): Promise<DuitkuApiResponse> {
  const response = await fetch(`${duitkuBaseUrl()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = (await response.json().catch(() => ({}))) as DuitkuApiResponse;
  if (!response.ok) {
    throw new Error(data.responseMessage || data.statusMessage || `Duitku request gagal (${response.status})`);
  }
  return data;
}

/** Membuat invoice Duitku V2. merchantOrderId harus unik dan maksimal 50 karakter. */
export async function createDuitkuInvoice(input: DuitkuInvoiceInput): Promise<DuitkuInvoiceResult> {
  if (!duitkuEnabled()) throw new Error('Duitku belum dikonfigurasi');

  const paymentAmount = Math.floor(Number(input.amount));
  const data = await duitkuRequest('/v2/inquiry', {
    merchantCode: env.duitkuMerchantCode,
    paymentAmount,
    paymentMethod: input.paymentMethod.toUpperCase(),
    merchantOrderId: input.merchantOrderId,
    productDetails: input.productDetails,
    customerVaName: input.customerName.slice(0, 20),
    email: input.customerEmail.slice(0, 50),
    callbackUrl: input.callbackUrl,
    returnUrl: input.returnUrl,
    signature: signature([env.duitkuMerchantCode, input.merchantOrderId, String(paymentAmount)]),
    expiryPeriod: 30,
    itemDetails: [{ name: input.productDetails, price: paymentAmount, quantity: 1 }]
  });

  if (data.responseCode && data.responseCode !== '00') {
    throw new Error(data.responseMessage || 'Duitku menolak permintaan pembayaran');
  }
  if (!data.paymentUrl && !data.qrString && !data.vaNumber) {
    throw new Error(data.responseMessage || 'Duitku tidak mengembalikan instruksi pembayaran');
  }

  return {
    reference: data.reference ? String(data.reference) : null,
    paymentUrl: data.paymentUrl ? String(data.paymentUrl) : null,
    qrString: data.qrString ? String(data.qrString) : null,
    vaNumber: data.vaNumber ? String(data.vaNumber) : null,
    amount: Number(data.amount || paymentAmount)
  };
}

/** Cek status transaksi ke Duitku (dipanggil saat verifikasi eksplisit, bukan tiap polling). */
export async function getDuitkuTransactionStatus(merchantOrderId: string): Promise<DuitkuTransactionStatus> {
  if (!duitkuEnabled()) throw new Error('Duitku belum dikonfigurasi');

  const data = await duitkuRequest('/transactionStatus', {
    merchantCode: env.duitkuMerchantCode,
    merchantOrderId,
    signature: signature([env.duitkuMerchantCode, merchantOrderId])
  });

  return {
    merchantOrderId: String(data.merchantOrderId || merchantOrderId),
    reference: data.reference ? String(data.reference) : null,
    amount: Number(data.amount || 0),
    statusCode: String(data.statusCode || ''),
    statusMessage: String(data.statusMessage || '')
  };
}

/** Signature callback: HMAC_SHA256(merchantCode + amount + merchantOrderId, apiKey). */
export function verifyDuitkuCallbackSignature(input: {
  merchantCode?: string;
  amount?: string | number;
  merchantOrderId?: string;
  signature?: string;
}): boolean {
  if (!duitkuEnabled()) return false;
  const { merchantCode, amount, merchantOrderId, signature: provided } = input;
  if (!merchantCode || amount === undefined || amount === '' || !merchantOrderId || !provided) return false;
  if (merchantCode !== env.duitkuMerchantCode) return false;
  return safeEqual(signature([merchantCode, String(amount), merchantOrderId]), provided);
}

/**
 * Status callback Duitku: 00 = SUCCESS, 01 = FAILED, 02 = CANCELED.
 * Status yang sama dipakai endpoint transactionStatus.
 */
export function duitkuStatusToOrderStatus(status: unknown): 'PAID' | 'FAILED' | 'CANCELLED' | 'PENDING' {
  const code = String(status ?? '').trim();
  if (code === '00') return 'PAID';
  if (code === '01') return 'FAILED';
  if (code === '02') return 'CANCELLED';
  return 'PENDING';
}

/** Daftar metode pembayaran aktif + biaya dari Duitku. Paket gratis tidak dipakai. */
export async function listDuitkuPaymentMethods(amount: number): Promise<
  Array<{ code: string; name: string; fee: number; image: string | null }>
> {
  if (!duitkuEnabled()) return [];
  const now = new Date();
  const datetime = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  const data = await duitkuRequest('/paymentmethod/getpaymentmethod', {
    merchantcode: env.duitkuMerchantCode,
    amount: Math.floor(amount),
    datetime,
    signature: signature([env.duitkuMerchantCode, String(Math.floor(amount)), datetime])
  });
  if (data.responseCode && data.responseCode !== '00') return [];
  return (data.paymentFee || []).map((fee) => ({
    code: String(fee.paymentMethod || ''),
    name: String(fee.paymentName || fee.paymentMethod || ''),
    fee: Number(fee.totalFee || 0),
    image: fee.paymentImage ? String(fee.paymentImage) : null
  }));
}
