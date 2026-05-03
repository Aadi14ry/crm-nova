import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import {
  appendAiMessage,
  getAiConversationById,
  listAiMessages,
} from '@/lib/ai/repository';

export async function GET(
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
    const { searchParams } = new URL(request.url);
    const limitRaw = Number(searchParams.get('limit') ?? '200');
    const limit = Number.isFinite(limitRaw) ? limitRaw : 200;

    const conversation = await getAiConversationById(id);
    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    const messages = await listAiMessages(id, limit);
    return NextResponse.json({
      conversation,
      messages,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch conversation messages';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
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

    const role = body?.role;
    const content = typeof body?.content === 'string' ? body.content.trim() : '';

    if (role !== 'user' && role !== 'assistant' && role !== 'system') {
      return NextResponse.json(
        { error: 'Invalid role. Expected one of: user, assistant, system.' },
        { status: 400 },
      );
    }

    if (!content) {
      return NextResponse.json({ error: 'Message content is required.' }, { status: 400 });
    }

    const conversation = await getAiConversationById(id);
    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    const message = await appendAiMessage({
      conversationId: id,
      role,
      content,
      provider: typeof body?.provider === 'string' ? body.provider : 'gemini',
      model: typeof body?.model === 'string' ? body.model : undefined,
      tokenUsage:
        body?.tokenUsage && typeof body.tokenUsage === 'object' ? body.tokenUsage : undefined,
      latencyMs: typeof body?.latencyMs === 'number' ? body.latencyMs : undefined,
      error: typeof body?.error === 'string' ? body.error : undefined,
      metadata: body?.metadata && typeof body.metadata === 'object' ? body.metadata : undefined,
    });

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to append message';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

