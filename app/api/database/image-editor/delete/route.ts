import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import { removeImageEditorAsset } from '@/lib/crm/image-editor-service';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function statusForDeleteError(message: string) {
  const lowered = message.toLowerCase();

  if (lowered.includes('not found')) {
    return 404;
  }

  if (lowered.includes('changed by another user')) {
    return 409;
  }

  return 500;
}

export async function POST(request: NextRequest) {
  const { unauthorized, forbidden } = await requireApiFeature('database');
  if (unauthorized) {
    return unauthorized;
  }

  if (forbidden) {
    return forbidden;
  }

  try {
    const payload: unknown = await request.json();
    const body = asRecord(payload);

    const assetId = typeof body?.assetId === 'string' ? body.assetId.trim() : '';
    const expectedRevisionRaw = Number(body?.expectedRevision);

    if (!assetId) {
      return NextResponse.json({ error: 'assetId is required.' }, { status: 400 });
    }

    const result = await removeImageEditorAsset({
      assetId,
      expectedRevision: Number.isFinite(expectedRevisionRaw)
        ? Math.floor(expectedRevisionRaw)
        : undefined,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete image editor asset.';
    return NextResponse.json({ error: message }, { status: statusForDeleteError(message) });
  }
}

