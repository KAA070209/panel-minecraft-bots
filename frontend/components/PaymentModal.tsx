'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { t } from '@/components/landing/copy';
import { Button, Modal } from '@/components/ui';
import { formatRupiah, type PaymentMethod } from '@/lib/payment';
import { createPaymentCheckout, fetchPaymentOrder } from '@/lib/paymentActions';
import { planLabel } from '@/lib/plans';
import type { OrderStatus, PaymentCheckout } from '@/lib/types';
import type { Plan } from '@/lib/plans';

const POLL_INTERVAL_MS = 5000;

interface PaymentModalProps {
  open: boolean;
  plan: Plan | null;
  methods: PaymentMethod[];
  onClose: () => void;
  onPaid: () => void;
  onFailed?: (message?: string) => void;
}

export function PaymentModal({ open, plan, methods, onClose, onPaid, onFailed }: PaymentModalProps) {
  const { language } = useLanguage();
  const [checkout, setCheckout] = useState<PaymentCheckout | null>(null);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const paidRef = useRef(false);
  const onPaidRef = useRef(onPaid);
  const onFailedRef = useRef(onFailed);

  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);
  useEffect(() => {
    onFailedRef.current = onFailed;
  }, [onFailed]);

  useEffect(() => {
    if (methods.length && !methods.some((method) => method.code === selectedMethod)) {
      setSelectedMethod(methods[0].code);
    }
  }, [methods, selectedMethod]);

  useEffect(() => {
    if (!open) return;
    setCheckout(null);
    setSelectedMethod(methods[0]?.code || '');
    setBusy(false);
    setVerifying(false);
    setError('');
    setVerificationError('');
    paidRef.current = false;
  }, [open, plan?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const orderId = checkout?.order?.id ?? null;
  const status: OrderStatus = checkout?.order?.status ?? 'PENDING';

  useEffect(() => {
    if (!open || !orderId || status !== 'PENDING') return;
    const timer = setInterval(() => {
      void (async () => {
        try {
          const data = await fetchPaymentOrder(orderId);
          if (data.order?.status === 'PAID') {
            if (!paidRef.current) {
              paidRef.current = true;
              onPaidRef.current();
            }
          } else if (data.order?.status && data.order.status !== 'PENDING') {
            setError(language === 'id' ? 'Pembayaran gagal atau dibatalkan. Silakan buat checkout baru.' : 'Payment failed or was cancelled. Please create a new checkout.');
            onFailedRef.current?.();
          }
        } catch {
          // Polling gagal sementara; dicoba lagi pada tick berikutnya.
        }
      })();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [open, orderId, status]);

  const handleSubmit = async () => {
    if (!plan || !selectedMethod) {
      setError(language === 'id' ? 'Pilih metode pembayaran terlebih dahulu.' : 'Please select a payment method first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await createPaymentCheckout(plan.id, selectedMethod);
      setCheckout(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : (language === 'id' ? 'Gagal membuat pembayaran.' : 'Failed to create payment.'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async () => {
    if (!orderId) return;
    setVerifying(true);
    setVerificationError('');
    try {
      const data = await fetchPaymentOrder(orderId, true);
      setCheckout((current) => (current ? { ...current, order: data.order } : current));
      setVerificationError(data.verificationError || '');
      if (data.order.status === 'PAID') {
        if (!paidRef.current) {
          paidRef.current = true;
          onPaidRef.current();
        }
      } else if (data.order.status === 'PENDING' && !data.verificationError) {
        setVerificationError(language === 'id' ? 'Pembayaran belum terdeteksi. Selesaikan pembayaran di halaman Duitku lalu cek lagi.' : 'Payment not detected yet. Complete payment on the Duitku page then check again.');
      } else if (data.order.status === 'FAILED' || data.order.status === 'CANCELLED' || data.order.status === 'EXPIRED') {
        setError(language === 'id' ? 'Pembayaran gagal atau dibatalkan. Silakan buat checkout baru.' : 'Payment failed or was cancelled. Please create a new checkout.');
      }
    } catch (err) {
      setVerificationError(err instanceof Error ? err.message : (language === 'id' ? 'Gagal memverifikasi pembayaran.' : 'Failed to verify payment.'));
    } finally {
      setVerifying(false);
    }
  };

  if (!open || !plan) return null;

  const amount = checkout?.amount || plan.amount;
  const selected = methods.find((method) => method.code === selectedMethod);
  const isPaid = status === 'PAID';

  return (
    <Modal open={open} onClose={onClose} title={checkout ? (language === 'id' ? 'Selesaikan Pembayaran' : 'Complete Payment') : (language === 'id' ? `Pembayaran ${planLabel(plan.id)}` : `${planLabel(plan.id)} Payment`)}>
      <div className="space-y-5">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-center">
          <p className="text-xs text-slate-500">{language === 'id' ? 'Total pembayaran' : 'Total payment'}</p>
          <p className="mt-1 text-2xl font-semibold text-white">{formatRupiah(amount)}</p>
          <p className="mt-1 text-xs text-slate-500">
            {planLabel(plan.id)} · {checkout ? `Order ${checkout.order.id.slice(0, 8)}` : (language === 'id' ? 'Pembayaran sekali, permanen' : 'One-time payment, permanent')}
          </p>
        </div>

        {!checkout ? (
          <>
            <div>
              <p className="mb-3 text-sm font-medium text-white">{language === 'id' ? 'Pilih metode pembayaran' : 'Choose a payment method'}</p>
              {methods.length ? (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {methods.map((method) => (
                    <label
                      key={method.code}
                      className={`flex cursor-pointer flex-wrap items-center gap-3 rounded-xl border px-3.5 py-3 transition ${
                        selectedMethod === method.code
                          ? 'border-brand-400/60 bg-brand-500/10'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={method.code}
                        checked={selectedMethod === method.code}
                        onChange={() => setSelectedMethod(method.code)}
                        className="h-4 w-4 accent-brand-500"
                      />
                      {method.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={method.image} alt="" className="h-6 w-10 rounded object-contain" />
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-white">{method.name}</span>
                        {method.hint ? <span className="block text-[11px] text-slate-500">{method.hint}</span> : null}
                      </span>
                      <span className="ml-auto shrink-0 text-xs text-slate-400">
                        {method.fee > 0 ? (language === 'id' ? `Est. biaya ${formatRupiah(method.fee)}` : `Est. fee ${formatRupiah(method.fee)}`) : (language === 'id' ? 'Tanpa biaya tambahan' : 'No extra fee')}
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center text-xs text-slate-400">
                  {language === 'id' ? 'Metode pembayaran belum tersedia. Hubungi administrator.' : 'No payment methods available. Contact an administrator.'}
                </p>
              )}
            </div>
            <Button className="w-full" loading={busy} disabled={!methods.length} onClick={() => void handleSubmit()} icon={<ShieldCheck className="h-4 w-4" />}>
              {language === 'id' ? 'Lanjutkan ke pembayaran' : 'Continue to payment'}
            </Button>
          </>
        ) : (
          <>
            <div className="rounded-xl border border-brand-400/30 bg-brand-500/[0.06] p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-brand-200">
                {isPaid ? <CheckCircle2 className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
                {isPaid ? (language === 'id' ? 'Pembayaran terverifikasi' : 'Payment verified') : (language === 'id' ? 'Menunggu pembayaran' : 'Waiting for payment')}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {language === 'id'
                  ? `Selesaikan pembayaran ${formatRupiah(amount)} melalui ${selected?.name || checkout.order.paymentMethod || 'Duitku'}. Status akan aktif otomatis setelah Duitku mengirim konfirmasi.`
                  : `Complete the ${formatRupiah(amount)} payment via ${selected?.name || checkout.order.paymentMethod || 'Duitku'}. Your plan will activate automatically after Duitku confirms.`}
              </p>
            </div>

            {checkout.paymentUrl ? (
              <a
                href={checkout.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-brand-400"
              >
                {language === 'id' ? 'Buka halaman pembayaran Duitku' : 'Open Duitku payment page'} <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}

            {checkout.vaNumber ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center">
                <p className="text-xs text-slate-500">{language === 'id' ? 'Nomor Virtual Account' : 'Virtual Account number'}</p>
                <p className="mt-1 select-all break-all font-mono text-lg text-white">{checkout.vaNumber}</p>
              </div>
            ) : null}

            {checkout.qrString ? (
              <p className="text-center text-[11px] text-slate-500">{language === 'id' ? 'Kode QRIS tersedia di halaman pembayaran Duitku.' : 'QRIS code is available on the Duitku payment page.'}</p>
            ) : null}

            {verificationError ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{verificationError}</span>
              </div>
            ) : null}

            {!isPaid ? (
              <Button
                variant="secondary"
                className="w-full"
                loading={verifying}
                onClick={() => void handleVerify()}
                icon={<RefreshCw className="h-4 w-4" />}
              >
                {language === 'id' ? 'Saya sudah bayar — cek sekarang' : "I've paid — check now"}
              </Button>
            ) : null}
          </>
        )}

        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
