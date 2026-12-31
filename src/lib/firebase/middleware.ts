import { NextResponse, type NextRequest } from 'next/server';

export const SESSION_COOKIE_NAME = '__session';

export async function updateSession(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasSession = Boolean(sessionCookie && sessionCookie.length > 20);

  const pathname = request.nextUrl.pathname;
  const isLoginPage = pathname.startsWith('/login');
  const isPublicPage = pathname === '/order' || pathname.startsWith('/order/');
  const isPublicAsset =
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.');

  if (!isPublicAsset && !isPublicPage) {
    if (!hasSession && !isLoginPage) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      return NextResponse.redirect(url);
    }

    if (hasSession && isLoginPage) {
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard';
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next({ request });
}
