import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import { persistImageEditorPreferences } from '@/lib/crm/image-editor-service';
import type {
  ImageEditorDimensionPresetId,
  ImageEditorFormatId,
  ImageEditorSizePresetId,
} from '@/lib/crm/image-editor-types';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function parseDimensionPreset(input: unknown): ImageEditorDimensionPresetId | undefined {
  if (input === 'original' || input === 'signature' || input === 'photo' || input === 'a4') {
    return input;
  }

  return undefined;
}

function parseSizePreset(input: unknown): ImageEditorSizePresetId | undefined {
  if (input === 'original' || input === '50kb' || input === '150kb' || input === '200kb' || input === '300kb') {
    return input;
  }

  return undefined;
}

function parseFormat(input: unknown): ImageEditorFormatId | undefined {
  if (input === 'jpg' || input === 'png' || input === 'pdf') {
    return input;
  }

  return undefined;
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

    if (!assetId || !Number.isFinite(expectedRevisionRaw)) {
      return NextResponse.json(
        { error: 'assetId and expectedRevision are required.' },
        { status: 400 },
      );
    }

    const result = await persistImageEditorPreferences({
      assetId,
      expectedRevision: Math.floor(expectedRevisionRaw),
      preferences: {
        selectedDimensionPreset: parseDimensionPreset(body?.selectedDimensionPreset),
        selectedSizePreset: parseSizePreset(body?.selectedSizePreset),
        selectedFormat: parseFormat(body?.selectedFormat),
      },
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to persist image editor preferences.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

