import { randomUUID } from 'node:crypto';

import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import { getImageEditorMissingConfig } from '@/lib/crm/image-editor-env';
import { executeImageEditorAction } from '@/lib/crm/image-editor-service';
import type {
  ImageEditorDimensionPresetId,
  ImageEditorExecuteActionInput,
  ImageEditorFormatId,
  ImageEditorSizePresetId,
} from '@/lib/crm/image-editor-types';

type ExecuteActionType = ImageEditorExecuteActionInput['actionType'];

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function parseActionType(input: unknown): ExecuteActionType | null {
  if (
    input === 'remove-background' ||
    input === 'scanner-enhance' ||
    input === 'crop' ||
    input === 'rotate' ||
    input === 'dimensions' ||
    input === 'size' ||
    input === 'format-conversion'
  ) {
    return input;
  }

  return null;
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

function statusForActionError(message: string) {
  const lowered = message.toLowerCase();

  if (lowered.includes('not found')) {
    return 404;
  }

  if (lowered.includes('changed by another user')) {
    return 409;
  }

  if (lowered.includes('already processing') || lowered.includes('already in progress')) {
    return 409;
  }

  if (
    lowered.includes('invalid crop rectangle') ||
    lowered.includes('unable to load source image binary') ||
    lowered.includes('unable to determine source dimensions')
  ) {
    return 400;
  }

  return 500;
}

export async function POST(request: NextRequest) {
  const { unauthorized, forbidden, session } = await requireApiFeature('database');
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
    const actionType = parseActionType(body?.actionType);
    const idempotencyKeyRaw =
      typeof body?.idempotencyKey === 'string' ? body.idempotencyKey.trim() : randomUUID();
    const expectedRevisionRaw = Number(body?.expectedRevision);

    if (!assetId || !actionType || !Number.isFinite(expectedRevisionRaw)) {
      return NextResponse.json(
        {
          error: 'assetId, actionType and expectedRevision are required.',
        },
        { status: 400 },
      );
    }

    if (actionType === 'remove-background' && getImageEditorMissingConfig().length > 0) {
      return NextResponse.json(
        {
          error:
            'Background removal provider is not configured. Set IMAGE_EDITOR_REMOVE_BG_API_KEY.',
        },
        { status: 503 },
      );
    }

    const preferencesInput = asRecord(body?.preferences);
    const payloadInput = asRecord(body?.payload);

    const result = await executeImageEditorAction({
      assetId,
      idempotencyKey: idempotencyKeyRaw,
      expectedRevision: Math.floor(expectedRevisionRaw),
      actionType,
      payload: payloadInput ?? undefined,
      preferences: {
        selectedDimensionPreset: parseDimensionPreset(preferencesInput?.selectedDimensionPreset),
        selectedSizePreset: parseSizePreset(preferencesInput?.selectedSizePreset),
        selectedFormat: parseFormat(preferencesInput?.selectedFormat),
      },
      actorUserId: session!.user.id,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to execute image editor action.';
    return NextResponse.json({ error: message }, { status: statusForActionError(message) });
  }
}

