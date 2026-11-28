import type { Metadata } from 'next';
import { TermsPage } from '@/components/legal/TermsPage';

export const metadata: Metadata = {
  title: 'Syarat & Ketentuan',
  description: 'Syarat dan ketentuan penggunaan layanan MineBotPanel.'
};

export default function TermsRoutePage() {
  return <TermsPage />;
}
