import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import type { Session } from 'next-auth';
import { authOptions } from '@/auth';
import { canAccessFeature, type FeatureKey } from '@/lib/auth/policy';

export function isSessionExpired(session: Session | null): boolean {
  if (!session?.sessionExpiresAt) {
    return false;
  }

  return new Date(session.sessionExpiresAt).getTime() <= Date.now();
}

export function isAdmin(session: Session | null): boolean {
  return session?.user?.role === 'admin';
}

export function canSessionAccessFeature(session: Session | null, feature: FeatureKey): boolean {
  if (!session?.user) {
    return false;
  }

  return canAccessFeature(
    {
      role: session.user.role,
      permissions: session.user.permissions,
    },
    feature,
  );
}

export async function requireAuthSession() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return {
      error: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }

  if (isSessionExpired(session)) {
    return {
      error: NextResponse.json({ error: 'Session expired' }, { status: 401 }),
    };
  }

  return { session };
}

export async function requireAdminSession() {
  const authResult = await requireAuthSession();
  if ('error' in authResult) {
    return authResult;
  }

  if (!isAdmin(authResult.session)) {
    return {
      error: NextResponse.json({ error: 'Admin access required' }, { status: 403 }),
    };
  }

  return authResult;
}

export async function requireFeatureSession(feature: FeatureKey) {
  const authResult = await requireAuthSession();
  if ('error' in authResult) {
    return authResult;
  }

  if (!canSessionAccessFeature(authResult.session, feature)) {
    return {
      error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    };
  }

  return authResult;
}
