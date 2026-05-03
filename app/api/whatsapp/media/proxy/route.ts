import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';

const ALLOWED_HOSTS = new Set([
  'novaaxis-bucket.s3.ap-south-1.amazonaws.com',
  'lookaside.fbsbx.com',
]);

function isAllowedMediaUrl(input: string) {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:') {
      return false;
    }

    return ALLOWED_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const { unauthorized, forbidden } = await requireApiFeature('whatsapp');
  if (unauthorized) {
    return unauthorized;
  }

  if (forbidden) {
    return forbidden;
  }

  const { searchParams } = new URL(request.url);
  const src = searchParams.get('src') ?? '';

  if (!src || !isAllowedMediaUrl(src)) {
    return NextResponse.json(
      { error: 'Invalid media source.' },
      { status: 400 },
    );
  }

  try {
    const upstream = await fetch(src, {
      cache: 'no-store',
      redirect: 'follow',
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: 'Unable to fetch media.' },
        { status: upstream.status },
      );
    }

    const contentType = upstream.headers.get('content-type') ?? 'application/octet-stream';
    const cacheControl = upstream.headers.get('cache-control') ?? 'private, max-age=60';
    const arrayBuffer = await upstream.arrayBuffer();

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to proxy media.' },
      { status: 500 },
    );
  }
}

