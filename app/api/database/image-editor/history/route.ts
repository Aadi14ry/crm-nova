import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import {
  redoImageEditorAsset,
  undoImageEditorAsset,
} from '@/lib/crm/image-editor-service';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function statusForHistoryError(message: string) {
  const lowered = message.toLowerCase();

  if (lowered.includes('not found')) {
    return 404;
  }

  if (lowered.includes('changed by another user')) {
    return 409;
  }

  if (lowered.includes('undo is not available') || lowered.includes('redo is not available')) {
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
    const direction = body?.direction === 'undo' || body?.direction === 'redo' ? body.direction : null;
    const expectedRevisionRaw = Number(body?.expectedRevision);

    if (!assetId || !direction || !Number.isFinite(expectedRevisionRaw)) {
      return NextResponse.json(
        { error: 'assetId, direction (undo|redo), and expectedRevision are required.' },
        { status: 400 },
      );
    }

    const expectedRevision = Math.floor(expectedRevisionRaw);
    const result =
      direction === 'undo'
        ? await undoImageEditorAsset({ assetId, expectedRevision })
        : await redoImageEditorAsset({ assetId, expectedRevision });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to process image editor history action.';
    return NextResponse.json({ error: message }, { status: statusForHistoryError(message) });
  }
}

