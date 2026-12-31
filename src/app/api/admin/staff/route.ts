import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb, hasAdminCredentials } from '@/lib/firebase/admin';
import { SESSION_COOKIE_NAME } from '@/lib/firebase/middleware';
import type { UserRole } from '@/types/database';

export const dynamic = 'force-dynamic';

const VALID_ROLES: UserRole[] = [
  'super_admin',
  'representative',
  'logistics_officer',
  'finance',
  'warehouse_manager',
];

async function verifyCallerIsSuperAdmin(req: NextRequest): Promise<{ uid: string } | null> {
  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();

  let uid: string | null = null;

  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    const decoded = await adminAuth.verifyIdToken(idToken);
    uid = decoded.uid;
  } else {
    const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (sessionCookie) {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
      uid = decoded.uid;
    }
  }

  if (!uid) return null;

  const profileSnap = await adminDb.collection('profiles').doc(uid).get();
  if (!profileSnap.exists) return null;

  const profile = profileSnap.data();
  if (profile?.role !== 'super_admin') return null;

  return { uid };
}

export async function POST(req: NextRequest) {
  try {
    if (!hasAdminCredentials()) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Firebase Admin credentials are not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY in .env.local.',
        },
        { status: 500 }
      );
    }

    const caller = await verifyCallerIsSuperAdmin(req);
    if (!caller) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Super Admin privileges are required.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawUserNumber = String(body.staff_user_number || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');
    const rawEmail = String(body.staff_email || '').trim().toLowerCase();
    const staffEmail =
      rawEmail || (rawUserNumber ? `${rawUserNumber.toLowerCase()}@staff.ecomvaultt.app` : '');
    const staffPassword = String(body.staff_password || '').trim();
    const staffFullName = String(body.staff_full_name || '').trim();
    const staffRole = String(body.staff_role || 'representative') as UserRole;
    const staffPhone = body.staff_phone ? String(body.staff_phone).trim() : null;

    if (!staffEmail || !staffPassword || !staffFullName) {
      return NextResponse.json(
        { success: false, error: 'User number (or email), full name, and temporary password are required.' },
        { status: 400 }
      );
    }

    if (staffPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Temporary password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    if (!VALID_ROLES.includes(staffRole)) {
      return NextResponse.json(
        { success: false, error: 'Invalid staff role specified.' },
        { status: 400 }
      );
    }

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const userRecord = await adminAuth.createUser({
      email: staffEmail,
      password: staffPassword,
      displayName: staffFullName,
      emailVerified: true,
    });

    await adminAuth.setCustomUserClaims(userRecord.uid, {
      role: staffRole,
      must_change_password: true,
    });

    const now = new Date().toISOString();
    await adminDb.collection('profiles').doc(userRecord.uid).set({
      full_name: staffFullName,
      user_number: rawUserNumber || '',
      email: staffEmail,
      role: staffRole,
      avatar_code: staffFullName.substring(0, 2).toUpperCase() || 'ST',
      avatar_color: 'a1',
      phone_number: staffPhone,
      is_online: false,
      last_seen_at: now,
      created_at: now,
      updated_at: now,
    });

    await adminDb.collection('audit_logs').add({
      action: 'staff.created',
      entity_type: 'staff',
      entity_id: userRecord.uid,
      details: `Provisioned ${staffFullName} (${rawUserNumber || staffEmail}) as ${staffRole}`,
      user_id: caller.uid,
      user_name: 'Super Admin',
      created_at: now,
    });

    return NextResponse.json(
      {
        success: true,
        user_id: userRecord.uid,
        user_number: rawUserNumber || null,
        email: staffEmail,
        temporary_password: staffPassword,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('[Admin Create Staff Error]:', err);
    const message =
      err?.code === 'auth/email-already-exists'
        ? 'A user with this email already exists.'
        : err?.message || 'Failed to register staff member.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
