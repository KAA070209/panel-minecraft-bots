import { apiFetch } from './api';
import type { PaymentCheckout, PaymentOrder, PaymentStatusResponse } from './types';
import type { PaymentMethod } from './payment';
import type { PlanId } from './plans';

/** Membuat checkout Duitku untuk paket berbayar setelah form pembayaran diisi. */
export async function createPaymentCheckout(planId: PlanId, paymentMethod: string): Promise<PaymentCheckout> {
  return apiFetch<PaymentCheckout>('/api/payments', {
    method: 'POST',
    body: { plan: planId, paymentMethod }
  });
}

/** Polling status lokal. verify=true meminta backend mengecek status ke Duitku. */
export async function fetchPaymentOrder(orderId: string, verify = false): Promise<PaymentStatusResponse> {
  return apiFetch<PaymentStatusResponse>(`/api/payments/${orderId}${verify ? '?verify=1' : ''}`);
}

export async function fetchPaymentMethods(planId: PlanId): Promise<PaymentMethod[]> {
  const data = await apiFetch<{ methods: PaymentMethod[]; configured: boolean }>(
    `/api/payments/methods?plan=${encodeURIComponent(planId)}`
  );
  return data.methods;
}
