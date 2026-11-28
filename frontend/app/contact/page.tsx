import type { Metadata } from 'next';
import { ContactPage } from '@/components/legal/ContactPage';

export const metadata: Metadata = {
  title: 'Kontak',
  description: 'Hubungi tim MineBotPanel untuk dukungan, pertanyaan produk, atau kebutuhan enterprise.'
};

export default function ContactRoutePage() {
  return <ContactPage />;
}
