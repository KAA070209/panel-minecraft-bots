import { Router } from 'express';
import { env } from '../config/env';
import { store } from '../db/store';
import { requireAuth } from '../lib/auth';
import { asyncHandler, badRequest, conflict, notFound } from '../lib/errors';
import { parseBody } from '../lib/http';
import { applyPlanToUser } from '../lib/planActivation';
import { getPlan, publicPlans } from '../lib/plans';
import { selectPlanSchema } from '../lib/validation';
import type { AuthedRequest } from '../types';

export function createPlanRoutes(): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json({ plans: publicPlans(), paymentEnabled: env.paymentEnabled });
    })
  );

  router.post(
    '/select',
    requireAuth,
    asyncHandler(async (req: AuthedRequest, res) => {
      const input = parseBody(selectPlanSchema, req.body);
      const plan = getPlan(input.plan);
      if (!plan) throw notFound('Paket tidak ditemukan');

      const user = await store.findUserById(req.user!.id);
      if (!user) throw notFound('User tidak ditemukan');

      const ownedBots = await store.countBots(user.id);
      if (ownedBots > plan.botLimit) {
        throw conflict(
          `Paket ${plan.name} hanya mendukung ${plan.botLimit} bot. Hapus ${ownedBots - plan.botLimit} bot atau pilih paket lebih besar.`,
          'PLAN_BOT_LIMIT_REACHED'
        );
      }

      // Paket berbayar tidak boleh diaktifkan tanpa pembayaran yang terverifikasi.
      if (plan.paid && user.plan !== plan.id) {
        const paidOrder = await store.findPaidOrder(user.id, plan.id);
        if (!paidOrder) {
          throw badRequest('Paket berbayar harus dibayar terlebih dahulu', 'PAYMENT_REQUIRED');
        }
      }

      const activated = await applyPlanToUser(user, plan, "dipilih oleh pemilik");
      if (!activated) throw notFound('User tidak ditemukan');
      res.json({ user: activated, plan });
    })
  );

  return router;
}
