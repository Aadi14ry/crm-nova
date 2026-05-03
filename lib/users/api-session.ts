import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';

import { authOptions } from '@/auth';
import { canAccessFeature, type FeatureKey } from '@/lib/auth/policy';
import { isSessionExpired } from '@/lib/auth/authorization';

export async function requireApiSession() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return {
      session: null,
      unauthorized: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    } as const;
  }

  if (isSessionExpired(session)) {
    return {
      session: null,
      unauthorized: NextResponse.json({ error: 'Session expired' }, { status: 401 }),
    } as const;
  }

  return {
    session,
    unauthorized: null,
  } as const;
}

export async function requireApiFeature(feature: FeatureKey) {
  const authResult = await requireApiSession();
  if (authResult.unauthorized || !authResult.session?.user) {
    return {
      ...authResult,
      forbidden: null,
    } as const;
  }

  const allowed = canAccessFeature(
    {
      role: authResult.session.user.role,
      permissions: authResult.session.user.permissions,
    },
    feature,
  );

  if (!allowed) {
    return {
      session: authResult.session,
      unauthorized: null,
      forbidden: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    } as const;
  }

  return {
    session: authResult.session,
    unauthorized: null,
    forbidden: null,
  } as const;
}

