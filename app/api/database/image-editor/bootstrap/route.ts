import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import { bootstrapImageEditorAssets } from '@/lib/crm/image-editor-repository';
import type { ImageEditorBootstrapImageInput } from '@/lib/crm/image-editor-types';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function parseBootstrapImages(input: unknown): ImageEditorBootstrapImageInput[] {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => {
      const sourceMessageId = typeof item.sourceMessageId === 'string' ? item.sourceMessageId.trim() : '';
      const sourcePhoneE164 = typeof item.sourcePhoneE164 === 'string' ? item.sourcePhoneE164.trim() : '';
      const sourceUrl = typeof item.sourceUrl === 'string' ? item.sourceUrl.trim() : '';

      return {
        sourceMessageId,
        sourcePhoneE164,
        sourceUrl,
      };
    })
    .filter((item) => Boolean(item.sourceMessageId && item.sourcePhoneE164));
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

    const conversationId = typeof body?.conversationId === 'string' ? body.conversationId.trim() : '';
    const images = parseBootstrapImages(body?.images);

    if (!conversationId) {
      return NextResponse.json({ error: 'conversationId is required.' }, { status: 400 });
    }

    if (images.length === 0) {
      return NextResponse.json({ assets: [] }, { status: 200 });
    }

    const result = await bootstrapImageEditorAssets({
      conversationId,
      images,
      actorUserId: session!.user.id,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to bootstrap image editor assets.';

    if (
      message.includes('Invalid source message for image editor bootstrap') ||
      message.includes('Source image URL is missing for image editor bootstrap') ||
      message.includes('Unsupported source media type for image editor') ||
      message.includes('Failed to fetch source image')
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

