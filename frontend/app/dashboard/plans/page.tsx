'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Crown, Info, Zap } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { Button, Card, DashboardHeader, PageLoader } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { FALLBACK_PAYMENT_METHODS, formatRupiah, type PaymentMethod } from '@/lib/payment';
import { fetchPaymentMethods, fetchPaymentOrder } from '@/lib/paymentActions';
import type { User } from '@/lib/types';
import type { Plan } from '@/lib/plans';
import { PaymentModal } from '@/components/PaymentModal';
import { cn } from '@/lib/utils';

export default function PlansPage() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const { language } = useLanguage();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [paymentEnabled, setPaymentEnabled] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>(FALLBACK_PAYMENT_METHODS);

  useEffect(() => {
    let active = true;
    apiFetch<{ plans: Plan[]; paymentEnabled: boolean }>('/api/plans')
      .then((data) => {
        if (active) {
          setPlans(data.plans);
          setPaymentEnabled(Boolean(data.paymentEnabled));
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : t('Gagal memuat paket.', language));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activatePlan = async (plan: Plan, wasPending: boolean) => {
    const data = await apiFetch<{ user: User }>('/api/plans/select', {
      method: 'POST',
      body: { plan: plan.id }
    });
    setUser(data.user);
    setSuccess(t('Paket {name} aktif. Kuota {limit} bot.', language, { name: plan.name, limit: data.user.botLimit }));
    const next = new URLSearchParams(window.location.search).get('next');
    if (wasPending && next && next.startsWith('/') && next !== '/dashboard/plans') {
      router.replace(next);
    }
  };

  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('order');
    if (!orderId) return;
    let cancelled = false;

    void (async () => {
      try {
        const data = await fetchPaymentOrder(orderId, true);
        if (cancelled || data.order.status !== 'PAID') {
          if (!cancelled && data.order.status === 'PENDING') {
            setError(t('Pembayaran masih diproses oleh Duitku. Status akan diperbarui otomatis.', language));
          }
          return;
        }
        const plan = plans.find((item) => item.id === data.order.plan);
        if (!plan) return;
        await activatePlan(plan, !user?.planSelected);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : t('Gagal memeriksa status pembayaran.', language));
      } finally {
        if (!cancelled) {
          const next = params.get('next');
          router.replace(next && next.startsWith('/') ? `/dashboard/plans?next=${encodeURIComponent(next)}` : '/dashboard/plans');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, plans, router]); // eslint-disable-line react-hooks/exhaustive-deps

  const choosePlan = async (plan: Plan) => {
    setBusyPlan(plan.id);
    setError('');
    setSuccess('');
    try {
      if (plan.paid) {
        if (!paymentEnabled) {
          setError(t('Pembayaran belum dikonfigurasi oleh administrator.', language));
          return;
        }
        setMethods(FALLBACK_PAYMENT_METHODS);
        setSelectedPlan(plan);
        try {
          const remote = await fetchPaymentMethods(plan.id);
          if (remote.length) setMethods(remote);
        } catch {
          // Tetap pakai daftar metode fallback.
        }
        return;
      }
      const wasPending = !user?.planSelected;
      await activatePlan(plan, wasPending);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Gagal memilih paket.', language));
    } finally {
      setBusyPlan(null);
    }
  };

  const handlePaymentPaid = () => {
    if (!selectedPlan) return;
    const plan = selectedPlan;
    const wasPending = !user?.planSelected;
    setSelectedPlan(null);
    void activatePlan(plan, wasPending).catch(() => {
      setError(t('Pembayaran terkonfirmasi, namun sinkronisasi paket gagal. Muat ulang halaman paket.', language));
    });
  };

  const handlePaymentFailed = (message?: string) => {
    setSelectedPlan(null);
    if (message) setError(message);
  };

  if (loading) return <PageLoader label={t('Memuat paket...', language)} error={error} />;

  return (
    <div className="space-y-7">
      <DashboardHeader
        title={t('Pilih Paket', language)}
        subtitle={t('Paket menentukan jumlah bot yang bisa dibuat dan dijalankan.', language)}
      />

      {!user?.planSelected ? (
        <div className="rounded-xl border border-brand-400/30 bg-brand-500/10 px-4 py-3 text-sm text-brand-200 animate-fade-in">
          {t('Pilih salah satu paket untuk melanjutkan ke dashboard dan mulai membuat bot.', language)}
        </div>
      ) : null}
      {error ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 animate-fade-in">{error}</div> : null}
      {success ? <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 animate-fade-in">{success}</div> : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 stagger-in">
        {plans.map((plan) => {
          const active = user?.planSelected === true && user?.plan === plan.id;
          return (
            <Card
              key={plan.id}
              className={cn(
                'smooth-card flex h-full flex-col p-6',
                plan.highlight && !active ? 'border-brand-400/30 bg-brand-500/[0.04]' : ''
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold text-white">{plan.name}</h2>
                {plan.badge ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-brand-300">
                    <Crown className="h-3 w-3" /> {plan.badge}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 min-h-[36px] text-xs leading-relaxed text-slate-500">{plan.description}</p>
              <div className="mt-5 flex items-end gap-1">
                <span className="text-3xl font-semibold tracking-tight text-white">{plan.price}</span>
                {plan.period ? <span className="mb-1 text-xs text-slate-500">{plan.period}</span> : null}
              </div>
              <div className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs text-brand-300">
                <Zap className="h-3.5 w-3.5" /> {t('Maksimal {limit} bot', language, { limit: plan.botLimit })}
              </div>
              <ul className="mt-5 flex-1 space-y-2.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-xs text-slate-300">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-500/15 text-brand-300">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <Button
                className="mt-6 w-full"
                variant={active ? 'outline' : 'primary'}
                loading={busyPlan === plan.id}
                disabled={active || (plan.paid && !paymentEnabled)}
                onClick={() => void choosePlan(plan)}
              >
                {active
                  ? t('Paket aktif', language)
                  : plan.paid
                    ? paymentEnabled
                      ? t('Bayar {name} · {amount}', language, { name: plan.name, amount: formatRupiah(plan.amount) })
                      : t('Pembayaran belum tersedia', language)
                    : t('Pilih paket ini', language)}
              </Button>
            </Card>
          );
        })}
      </div>

      <Card className="flex items-start gap-3 border-white/10 bg-white/[0.02] p-5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <div>
          {paymentEnabled ? (
            <>
              <p className="text-sm font-medium text-white">{t('Pembayaran paket berbayar via Duitku', language)}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {t('Memilih paket berbayar membuka form pembayaran terlebih dahulu. Paket baru aktif setelah Duitku mengonfirmasi pembayaran (callback otomatis); kuota bot disesuaikan dengan batas paket.', language)}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-white">{t('Belum ada pembayaran otomatis', language)}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {t('Isi kredensial Duitku di backend untuk mengaktifkan pembayaran. Selain itu, administrator dapat menyesuaikan kuota bot Anda kapan saja.', language)}
              </p>
            </>
          )}
        </div>
      </Card>

      <PaymentModal
        open={Boolean(selectedPlan)}
        plan={selectedPlan}
        methods={methods}
        onClose={() => setSelectedPlan(null)}
        onPaid={handlePaymentPaid}
        onFailed={handlePaymentFailed}
      />
    </div>
  );
}
