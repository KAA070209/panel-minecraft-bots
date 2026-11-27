import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const COOKIE_NAME = 'mbp_token';

export function middleware(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  const { pathname } = request.nextUrl;

  if (!token) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith('/admin') && !isAdminToken(token)) {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

/**
 * Middleware Edge tidak bisa memverifikasi JWT dengan dependensi Node, jadi
 * pemeriksaan awal hanya membaca payload claim role. Validasi tanda tangan
 * tetap dilakukan backend pada setiap request API.
 */
function isAdminToken(token: string): boolean {
  try {
    const part = token.split('.')[1];
    if (!part) return false;
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized)) as { role?: string };
    return payload.role === 'ADMIN';
  } catch {
    return false;
  }
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*']
};
