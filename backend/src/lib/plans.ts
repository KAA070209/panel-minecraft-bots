/**
 * Katalog paket yang dipakai backend untuk memvalidasi pilihan paket dan
 * menentukan kuota bot. Paket `free` tidak berbayar; `pro` dan `enterprise`
 * memakai alur pembayaran Duitku (lihat src/lib/duitku.ts dan modules/payments.routes.ts).
 * `amount` adalah nominal dalam Rupiah untuk pembayaran Duitku (pembayaran permanen / sekali).
 */
export const PLAN_IDS = ['free', 'pro', 'enterprise'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanDefinition {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  description: string;
  botLimit: number;
  features: string[];
  badge?: string;
  highlight?: boolean;
  paid: boolean;
  amount: number;
}

export const PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    price: 'Gratis',
    period: '',
    description: 'Untuk mencoba panel dan kebutuhan pribadi.',
    botLimit: 1,
    features: ['Maksimal 1 bot', 'Konsol live real-time', 'Server tersimpan'],
    paid: false,
    amount: 0
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 'Rp 50.000',
    period: 'sekali',
    description: 'Untuk pemain serius dan clan kecil.',
    botLimit: 5,
    features: ['Maksimal 5 bot', 'Semua fitur Free', 'Kontrol bot penuh'],
    badge: 'Paling Populer',
    highlight: true,
    paid: true,
    amount: 50000
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Rp 149.000',
    period: 'sekali',
    description: 'Untuk jaringan server besar dan komunitas.',
    botLimit: 20,
    features: ['Maksimal 20 bot', 'Semua fitur Pro', 'Prioritas dukungan'],
    paid: true,
    amount: 149000
  }
];

export const DEFAULT_PLAN: PlanDefinition = PLANS[0];

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === 'string' && (PLAN_IDS as readonly string[]).includes(value);
}

export function getPlan(id: string): PlanDefinition | undefined {
  return PLANS.find((plan) => plan.id === id);
}

export function publicPlans(): PlanDefinition[] {
  return PLANS;
}
