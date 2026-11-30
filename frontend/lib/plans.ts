import type { User } from './types';

export type PlanId = 'free' | 'pro' | 'enterprise';

export interface Plan {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  description: string;
  botLimit: number;
  features: string[];
  badge?: string;
  highlight?: boolean;
  /** Paket berbayar (memerlukan alur pembayaran Duitku). */
  paid: boolean;
  /** Nominal harga dalam Rupiah untuk pembayaran Duitku. */
  amount: number;
}

const PLAN_LABELS: Record<string, string> = {
  free: 'Free',
  pro: 'Pro',
  enterprise: 'Enterprise'
};

export function planLabel(plan: string): string {
  return PLAN_LABELS[plan] || plan;
}

/** Cadangan bila paket belum terkonfirmasi (mis. sesi lama); normalnya Free sudah aktif otomatis dari backend. */
export function afterAuthPath(user: User | null, fallback = '/dashboard'): string {
  return user && !user.planSelected ? '/dashboard/plans' : fallback;
}
