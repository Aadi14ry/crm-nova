import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import {
  getAiConversationById,
  maybeAutoTitleConversation,
  softDeleteAiConversation,
  updateAiConversation,
} from '@/lib/ai/repository';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { id } = await context.params;
    const conversation = await getAiConversationById(id);

    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ conversation });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch conversation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { id } = await context.params;
    const body = await request.json();

    const title = typeof body?.title === 'string' ? body.title.trim() : undefined;
    const autoTitle = Boolean(body?.autoTitle);

    const conversation = autoTitle
      ? await maybeAutoTitleConversation(id)
      : await updateAiConversation(id, {
          ...(typeof title === 'string' && title ? { title } : {}),
          metadata:
            body?.metadata && typeof body.metadata === 'object'
              ? body.metadata
              : undefined,
        });

    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ conversation });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update conversation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { id } = await context.params;
    const conversation = await softDeleteAiConversation(id);

    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, conversation });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete conversation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

