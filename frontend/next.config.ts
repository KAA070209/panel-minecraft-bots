import type { NextConfig } from 'next';

// Halaman auth/dashboard tidak boleh disimpan browser: setelah logout, tombol
// back harus meminta halaman baru dan mengecek ulang sesi ke backend.
const noStore = [{ key: 'Cache-Control', value: 'no-store, max-age=0' }];
const privateRoutes = [
  '/dashboard',
  '/dashboard/:path*',
  '/admin',
  '/admin/:path*',
  '/login',
  '/register',
  '/forgot-password',
  '/auth/discord'
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return privateRoutes.map((source) => ({ source, headers: noStore }));
  }
};

export default nextConfig;
