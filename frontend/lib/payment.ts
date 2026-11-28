export interface PaymentMethod {
  code: string;
  name: string;
  fee: number;
  image: string | null;
  hint: string | null;
}

/** Fallback bila daftar metode dari Duitku belum bisa diambil. */
export const FALLBACK_PAYMENT_METHODS: PaymentMethod[] = [
  { code: 'SP', name: 'ShopeePay QRIS', fee: 0, image: null, hint: 'Bayar lewat aplikasi Shopee' },
  { code: 'NQ', name: 'Nobu QRIS', fee: 0, image: null, hint: 'Bayar lewat aplikasi Nobu' },
  { code: 'SQ', name: 'Nusapay QRIS', fee: 0, image: null, hint: 'Bayar lewat aplikasi Nusapay' },
  { code: 'BC', name: 'BCA Virtual Account', fee: 0, image: null, hint: 'Transfer ke nomor VA BCA' },
  { code: 'M2', name: 'Mandiri Virtual Account', fee: 0, image: null, hint: 'Transfer ke nomor VA Mandiri' },
  { code: 'I1', name: 'BNI Virtual Account', fee: 0, image: null, hint: 'Transfer ke nomor VA BNI' },
  { code: 'BR', name: 'BRI Virtual Account', fee: 0, image: null, hint: 'Transfer ke nomor VA BRI' },
  { code: 'OV', name: 'OVO', fee: 0, image: null, hint: 'Bayar lewat aplikasi OVO' },
  { code: 'SA', name: 'ShopeePay', fee: 0, image: null, hint: 'Bayar lewat aplikasi Shopee' },
  { code: 'DA', name: 'DANA', fee: 0, image: null, hint: 'Bayar lewat aplikasi DANA' },
  { code: 'VC', name: 'Kartu Kredit / Debit', fee: 0, image: null, hint: 'Visa, MasterCard, JCB' }
];

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);
}
