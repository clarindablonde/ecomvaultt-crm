import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, hasAdminCredentials } from '@/lib/firebase/admin';
import { SESSION_COOKIE_NAME } from '@/lib/firebase/middleware';

export const dynamic = 'force-dynamic';

const SESSION_EXPIRES_IN_MS = 60 * 60 * 24 * 5 * 1000; // 5 days

export async function POST(req: NextRequest) {
  try {
    const { idToken } = await req.json();

    if (!idToken || typeof idToken !== 'string') {
      return NextResponse.json({ error: 'Missing Firebase ID token' }, { status: 400 });
    }

    let cookieValue = idToken;
    let maxAgeSeconds = 60 * 60; // 1 hour fallback if no Admin SDK credentials

    if (hasAdminCredentials()) {
      const adminAuth = getAdminAuth();
      await adminAuth.verifyIdToken(idToken);
      cookieValue = await adminAuth.createSessionCookie(idToken, {
        expiresIn: SESSION_EXPIRES_IN_MS,
      });
      maxAgeSeconds = Math.floor(SESSION_EXPIRES_IN_MS / 1000);
    }

    const response = NextResponse.json({ status: 'ok' }, { status: 200 });
    response.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: maxAgeSeconds,
    });

    return response;
  } catch (err: any) {
    console.error('[Auth Session Error]:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to create auth session' },
      { status: 401 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ status: 'signed_out' }, { status: 200 });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
