import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';

export const metadata: Metadata = {
  title: {
    default: 'MineBotPanel — Kelola bot Minecraft dari satu dashboard',
    template: '%s · MineBotPanel'
  },
  description:
    'Panel web untuk membuat, menjalankan, memantau, dan mengontrol bot Minecraft AFK secara real-time.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
