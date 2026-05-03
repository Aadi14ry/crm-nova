import { getToken } from 'next-auth/jwt';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import {
  canAccessFeature,
  normalizePermissionClaims,
  normalizeRole,
  resolveFallbackPath,
  resolveFeatureFromPathname,
} from '@/lib/auth/policy';

function isSessionExpired(session: { sessionExpiresAt?: string } | null): boolean {
  if (!session?.sessionExpiresAt) {
    return false;
  }

  return new Date(session.sessionExpiresAt).getTime() <= Date.now();
}

export const config = {
  matcher: [
    // Protect app pages only. Exclude API routes, auth pages, Next internals, and static asset files.
    // NOTE: Keeping /api outside middleware is required for NextAuth endpoints like /api/auth/session.
    '/((?!api|login|_next|favicon.ico|sitemap.xml|robots.txt|.*\\..*).*)',
  ],
};

export default async function middleware(req: NextRequest) {
  const { pathname, origin } = req.nextUrl;

  const token = await getToken({
    req,
    secret: process.env.SESSION_SECRET || process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('callbackUrl', pathname + req.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  if (isSessionExpired({ sessionExpiresAt: token.sessionExpiresAt as string | undefined })) {
    const loginUrl = new URL('/login?reason=session-expired', origin);
    return NextResponse.redirect(loginUrl);
  }

  const feature = resolveFeatureFromPathname(pathname);
  if (feature) {
    const role = normalizeRole(token.role);
    const permissions = normalizePermissionClaims(token.permissions);
    const allowed = canAccessFeature({ role, permissions }, feature);

    if (!allowed) {
      const fallbackPath = resolveFallbackPath({ role, permissions });
      return NextResponse.redirect(new URL(fallbackPath, origin));
    }
  }

  return NextResponse.next();
}
