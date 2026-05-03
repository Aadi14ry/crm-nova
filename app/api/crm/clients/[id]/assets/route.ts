import { NextRequest, NextResponse } from 'next/server';

import { uploadCrmClientAssets } from '@/lib/crm/repository';
import { requireApiFeature } from '@/lib/users/api-session';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireApiFeature('database');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { id } = await context.params;
    const body = await request.json();
    const assets: unknown[] = Array.isArray(body?.assets) ? body.assets : [];

    const normalizedAssets = assets
      .map((asset: unknown) => {
        if (!asset || typeof asset !== 'object') {
          return null;
        }

        const candidate = asset as Record<string, unknown>;
        const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
        const mimeType =
          typeof candidate.mimeType === 'string' ? candidate.mimeType.trim() : '';
        const previewUrl =
          typeof candidate.previewUrl === 'string' ? candidate.previewUrl.trim() : '';
        const size =
          typeof candidate.size === 'number' && Number.isFinite(candidate.size)
            ? Math.max(0, Math.floor(candidate.size))
            : 0;
        const kind =
          candidate.kind === 'image' || candidate.kind === 'document'
            ? candidate.kind
            : null;

        if (!name || !mimeType || !previewUrl || !kind) {
          return null;
        }

        return {
          name,
          mimeType,
          previewUrl,
          size,
          kind,
        };
      })
      .filter(
        (
          asset,
        ): asset is {
          name: string;
          mimeType: string;
          previewUrl: string;
          size: number;
          kind: 'image' | 'document';
        } => asset !== null,
      );

    const client = await uploadCrmClientAssets(id, normalizedAssets);
    if (!client) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    return NextResponse.json({ client });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to upload client assets.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

