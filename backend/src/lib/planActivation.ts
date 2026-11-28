import { store } from '../db/store';
import { getPlan, type PlanDefinition } from './plans';
import { publicUser } from './views';
import type { PublicUser, UserRecord } from '../types';

/**
 * Satu tempat untuk menerapkan paket ke user: update kuota, sinkron worker,
 * dan tulis log. Dipakai baik oleh pilih paket gratis maupun pembayaran Duitku.
 */
export async function applyPlanToUser(
  user: UserRecord,
  plan: PlanDefinition,
  source: string
): Promise<PublicUser | null> {
  const updated = await store.updateUser(user.id, {
    plan: plan.id,
    bot_limit: plan.botLimit,
    plan_selected: true
  });
  if (!updated) return null;

  const worker = await store.findWorkerByUserId(updated.id);
  if (worker) {
    await store.updateWorker(worker.id, { max_bots: plan.botLimit });
  } else {
    await store.createWorker({
      userId: updated.id,
      name: `Worker ${updated.name}`,
      maxBots: plan.botLimit,
      status: 'OFFLINE'
    });
  }

  await store.addSystemLog('INFO', `Paket ${plan.name} aktif (${source}) untuk ${updated.email}`, {
    userId: updated.id,
    plan: plan.id,
    botLimit: plan.botLimit
  });
  return publicUser(updated);
}

/**
 * Aktivasi setelah pembayaran terverifikasi (callback Duitku atau cek status).
 * Idempoten: aman dipanggil berkali-kali untuk order yang sama.
 */
export async function activatePaidOrder(orderId: string): Promise<PublicUser | null> {
  const order = await store.getOrderById(orderId);
  if (!order || order.status !== 'PAID') return null;

  const plan = getPlan(order.plan);
  if (!plan) return null;
  const user = await store.findUserById(order.userId);
  if (!user) return null;

  if (user.plan === plan.id && user.planSelected) return publicUser(user);
  return applyPlanToUser(user, plan, `pembayaran order ${order.id}`);
}
