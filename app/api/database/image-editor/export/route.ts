import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import { resolveImageEditorExport } from '@/lib/crm/image-editor-service';
import type { ImageEditorFormatId } from '@/lib/crm/image-editor-types';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function parseFormat(input: unknown): ImageEditorFormatId | undefined {
  if (input === 'jpg' || input === 'png' || input === 'pdf') {
    return input;
  }

  return undefined;
}

function extensionForMime(mimeType: string) {
  if (mimeType === 'image/jpeg') {
    return 'jpg';
  }

  if (mimeType === 'image/png') {
    return 'png';
  }

  if (mimeType === 'application/pdf') {
    return 'pdf';
  }

  return 'bin';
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
    const requestBody = asRecord(payload);

    const assetId = typeof requestBody?.assetId === 'string' ? requestBody.assetId.trim() : '';
    if (!assetId) {
      return NextResponse.json({ error: 'assetId is required.' }, { status: 400 });
    }

    const exportResult = await resolveImageEditorExport({
      assetId,
      format: parseFormat(requestBody?.format),
    });

    const extension = extensionForMime(exportResult.mimeType);
    const fileName = `${exportResult.asset.id}-v${exportResult.asset.currentVersionIndex}.${extension}`;

    const responseBody = new Uint8Array(exportResult.buffer);

    return new NextResponse(responseBody, {
      status: 200,
      headers: {
        'Content-Type': exportResult.mimeType,
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to export image editor asset.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const { unauthorized, forbidden } = await requireApiFeature('database');
  if (unauthorized) {
    return unauthorized;
  }

  if (forbidden) {
    return forbidden;
  }

  try {
    const { searchParams } = new URL(request.url);
    const assetId = (searchParams.get('assetId') ?? '').trim();
    const format = parseFormat(searchParams.get('format'));

    if (!assetId) {
      return NextResponse.json({ error: 'assetId is required.' }, { status: 400 });
    }

    const exportResult = await resolveImageEditorExport({ assetId, format });
    const extension = extensionForMime(exportResult.mimeType);
    const fileName = `${exportResult.asset.id}-v${exportResult.asset.currentVersionIndex}.${extension}`;
    const responseBody = new Uint8Array(exportResult.buffer);

    return new NextResponse(responseBody, {
      status: 200,
      headers: {
        'Content-Type': exportResult.mimeType,
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to export image editor asset.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

