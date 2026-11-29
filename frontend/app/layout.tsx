import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { LanguageProvider } from '@/components/LanguageProvider';

export const metadata: Metadata = {
  title: {
    default: 'MineBotPanel - Kelola bot Minecraft dari satu dashboard',
    template: '%s | MineBotPanel'
  },
  description:
    'Panel web untuk membuat, menjalankan, memantau, dan mengontrol bot Minecraft AFK secara real-time.',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/png', sizes: '1024x1024' }],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }]
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <LanguageProvider>
          <AuthProvider>{children}</AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
