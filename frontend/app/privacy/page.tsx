import type { Metadata } from 'next';
import { PrivacyPolicyPage } from '@/components/legal/PrivacyPolicyPage';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi',
  description: 'Kebijakan privasi MineBotPanel mengenai pengumpulan, penggunaan, dan perlindungan data pengguna.'
};

export default function PrivacyPage() {
  return <PrivacyPolicyPage />;
}
