import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { store } from '../db/store';
import { requireAuth } from '../lib/auth';
import {
  createDuitkuInvoice,
  DUITKU_PAYMENT_METHODS,
  duitkuStatusToOrderStatus,
  getDuitkuTransactionStatus,
  isSupportedPaymentMethod,
  listDuitkuPaymentMethods,
  verifyDuitkuCallbackSignature
} from '../lib/duitku';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { activatePaidOrder } from '../lib/planActivation';
import { getPlan } from '../lib/plans';
import { checkoutSchema, orderIdSchema } from '../lib/validation';
import type { AuthedRequest, OrderStatus } from '../types';

const methodsQuerySchema = z.object({ plan: z.enum(['free', 'pro', 'enterprise']) });

function duitkuCallbackUrl(): string {
  return env.duitkuCallbackUrl || `http://localhost:${env.port}/api/payments/duitku/callback`;
}

function duitkuReturnUrl(orderId: string): string {
  const base = env.duitkuReturnUrl || `${env.frontendUrl}/dashboard/plans`;
  return `${base}${base.includes('?') ? '&' : '?'}order=${encodeURIComponent(orderId)}`;
}

export function createPaymentRoutes(): Router {
  const router = Router();

  /**
   * Daftar metode pembayaran yang ditampilkan pada form pembayaran.
   * Memakai data aktif dari Duitku bila tersedia, dengan fallback statis.
   */
  router.get(
    '/methods',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(methodsQuerySchema, req.query);
      const plan = getPlan(input.plan);
      if (!plan) throw notFound('Paket tidak ditemukan');
      if (!plan.paid) return res.json({ methods: [], configured: false });

      const hints = new Map<string, string>(DUITKU_PAYMENT_METHODS.map((method) => [method.code, method.hint]));
      let methods: Array<{ code: string; name: string; fee: number; image: string | null; hint: string | null }>;

      try {
        const remote = await listDuitkuPaymentMethods(plan.amount);
        methods = remote
          .filter((method) => method.code)
          .map((method) => ({
            ...method,
            hint: hints.get(method.code) || null
          }));
      } catch {
        methods = DUITKU_PAYMENT_METHODS.map((method) => ({
          code: method.code,
          name: method.name,
          fee: 0,
          image: null,
          hint: method.hint
        }));
      }

      if (!methods.length) {
        methods = DUITKU_PAYMENT_METHODS.map((method) => ({
          code: method.code,
          name: method.name,
          fee: 0,
          image: null,
          hint: method.hint
        }));
      }

      res.json({ methods, configured: true });
    })
  );

  /**
   * Membuat invoice Duitku untuk paket berbayar. Dipanggil setelah user
   * mengisi form pembayaran, bukan saat klik paket.
   */
  router.post(
    '/',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(checkoutSchema, req.body);
      const plan = getPlan(input.plan);
      if (!plan) throw notFound('Paket tidak ditemukan');
      if (!plan.paid) throw badRequest('Paket gratis tidak memerlukan pembayaran', 'PLAN_NOT_PAID');
      if (!isSupportedPaymentMethod(input.paymentMethod)) {
        throw badRequest('Metode pembayaran tidak didukung', 'PAYMENT_METHOD_INVALID');
      }
      if (!env.duitkuMerchantCode || !env.duitkuApiKey) {
        throw badRequest('Pembayaran belum dikonfigurasi oleh administrator', 'PAYMENT_NOT_CONFIGURED');
      }

      const user = await store.findUserById(req.user!.id);
      if (!user) throw notFound('User tidak ditemukan');
      if (!user.active) throw badRequest('Akun dinonaktifkan');

      const ownedBots = await store.countBots(user.id);
      if (ownedBots > plan.botLimit) {
        throw conflict(
          `Paket ${plan.name} hanya mendukung ${plan.botLimit} bot. Hapus ${ownedBots - plan.botLimit} bot atau pilih paket lebih besar.`,
          'PLAN_BOT_LIMIT_REACHED'
        );
      }

      await store.cancelPendingOrders(user.id, plan.id);
      const order = await store.createOrder({
        userId: user.id,
        plan: plan.id,
        amount: plan.amount,
        status: 'PENDING',
        paymentMethod: input.paymentMethod
      });

      try {
        const invoice = await createDuitkuInvoice({
          merchantOrderId: order.id,
          amount: plan.amount,
          paymentMethod: input.paymentMethod,
          productDetails: `MineBotPanel ${plan.name}`,
          customerName: user.name,
          customerEmail: user.email,
          callbackUrl: duitkuCallbackUrl(),
          returnUrl: duitkuReturnUrl(order.id)
        });
        const updated = await store.updateOrder(order.id, {
          payment_reference: invoice.reference,
          payment_url: invoice.paymentUrl,
          qr_string: invoice.qrString,
          va_number: invoice.vaNumber
        });
        await store.addSystemLog('INFO', `Checkout Duitku dibuat: ${plan.name} (${plan.amount}) untuk ${user.email}`, {
          userId: user.id,
          orderId: order.id,
          plan: plan.id,
          amount: plan.amount,
          paymentMethod: input.paymentMethod
        });
        return res.status(201).json({
          order: updated || order,
          paymentUrl: invoice.paymentUrl,
          qrString: invoice.qrString,
          vaNumber: invoice.vaNumber,
          reference: invoice.reference,
          amount: plan.amount
        });
      } catch (error) {
        await store.updateOrder(order.id, { status: 'FAILED' });
        const message = error instanceof Error ? error.message : 'Gagal membuat pembayaran';
        throw badRequest(message, 'PAYMENT_CREATE_FAILED');
      }
    })
  );

  /**
   * Cek status order. Polling frontend sengaja TIDAK menanyakan Duitku tiap
   * tick; verifikasi ke Duitku hanya dilakukan lewat callback atau ?verify=1
   * (tombol "saya sudah bayar" / halaman return).
   */
  router.get(
    '/:id',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(orderIdSchema, { id: req.params.id });
      let order = await store.getOrderById(input.id, req.user!.id);
      if (!order) throw notFound('Pesanan tidak ditemukan');

      let verificationError: string | null = null;
      if (req.query.verify === '1' && order.status === 'PENDING') {
        try {
          const transaction = await getDuitkuTransactionStatus(order.id);
          const nextStatus = duitkuStatusToOrderStatus(transaction.statusCode);
          if (transaction.amount && Number(transaction.amount) !== order.amount) {
            verificationError = 'Nominal pembayaran tidak sesuai dengan order.';
          } else if (nextStatus !== 'PENDING') {
            const updated = await store.updateOrder(order.id, {
              status: nextStatus,
              payment_reference: transaction.reference || order.paymentReference
            });
            order = updated || order;
            if (nextStatus === 'PAID') await activatePaidOrder(order.id);
          }
        } catch (error) {
          verificationError = error instanceof Error ? error.message : 'Gagal memverifikasi ke Duitku.';
        }
      }

      res.json({ order, verificationError });
    })
  );

  /**
   * Callback Duitku (application/x-www-form-urlencoded).
   * HMAC SHA256(merchantCode + amount + merchantOrderId) dengan API key.
   * resultCode 00 = berhasil, 01 = gagal, 02 = dibatalkan.
   */
  router.post(
    '/duitku/callback',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const merchantCode = typeof body.merchantCode === 'string' ? body.merchantCode : '';
      const amount = typeof body.amount === 'string' || typeof body.amount === 'number' ? body.amount : '';
      const merchantOrderId = typeof body.merchantOrderId === 'string' ? body.merchantOrderId : '';
      const signature = typeof body.signature === 'string' ? body.signature : '';

      if (!verifyDuitkuCallbackSignature({ merchantCode, amount, merchantOrderId, signature })) {
        return res.status(401).json({ error: 'Tanda tangan Duitku tidak valid', code: 'DUITKU_SIGNATURE_INVALID' });
      }

      const order = await store.getOrderById(merchantOrderId);
      if (!order || Number(amount) !== order.amount) {
        await store.addSystemLog('WARN', `Callback Duitku diabaikan: order/reference tidak cocok (${merchantOrderId})`, {
          merchantOrderId,
          amount: Number(amount)
        });
        return res.status(200).send('OK');
      }

      let nextStatus: OrderStatus = duitkuStatusToOrderStatus(body.resultCode);
      if (nextStatus === 'PAID') {
        try {
          const transaction = await getDuitkuTransactionStatus(merchantOrderId);
          if (duitkuStatusToOrderStatus(transaction.statusCode) !== 'PAID') nextStatus = 'PENDING';
        } catch {
          // Gagal cek tambahan: callback bertanda tangan valid tetap dipercaya.
        }
      }

      await store.updateOrder(order.id, {
        status: nextStatus,
        payment_reference: typeof body.reference === 'string' && body.reference ? body.reference : order.paymentReference,
        payment_method: typeof body.paymentCode === 'string' && body.paymentCode ? body.paymentCode : order.paymentMethod
      });
      if (nextStatus === 'PAID') await activatePaidOrder(order.id);

      res.status(200).send('OK');
    })
  );

  return router;
}
