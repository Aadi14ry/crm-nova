import { NextRequest, NextResponse } from 'next/server';

import { requireApiFeature } from '@/lib/users/api-session';
import {
  appendAiMessage,
  createAiConversation,
  getAiConversationById,
  listAiConversations,
  listAiMessages,
  softDeleteAiConversation,
} from '@/lib/ai/repository';

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get('id')?.trim();
    const includeMessages = searchParams.get('includeMessages') === 'true';

    if (conversationId) {
      const conversation = await getAiConversationById(conversationId);
      if (!conversation) {
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
      }

      if (includeMessages) {
        const limitRaw = Number(searchParams.get('limit') ?? '200');
        const limit = Number.isFinite(limitRaw) ? limitRaw : 200;
        const messages = await listAiMessages(conversationId, limit);
        return NextResponse.json({ conversation, messages });
      }

      return NextResponse.json({ conversation });
    }

    const workspaceKey = searchParams.get('workspaceKey') || 'shared';
    const limitRaw = Number(searchParams.get('limit') ?? '100');
    const limit = Number.isFinite(limitRaw) ? limitRaw : 100;

    const conversations = await listAiConversations({
      workspaceKey,
      limit,
    });

    return NextResponse.json({ conversations });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list AI conversations';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const body = await request.json();

    const conversationId = typeof body?.conversationId === 'string' ? body.conversationId.trim() : '';
    const role = body?.role;
    const content = typeof body?.content === 'string' ? body.content.trim() : '';

    if (conversationId && (role === 'user' || role === 'assistant' || role === 'system') && content) {
      const conversation = await getAiConversationById(conversationId);
      if (!conversation) {
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
      }

      const message = await appendAiMessage({
        conversationId,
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
    }

    const title = typeof body?.title === 'string' ? body.title : undefined;

    const conversation = await createAiConversation({
      title,
      workspaceKey: 'shared',
      metadata: {
        mode: 'user-workspace',
      },
    });

    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create AI conversation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get('id')?.trim();

    if (!conversationId) {
      return NextResponse.json({ error: 'Conversation id is required' }, { status: 400 });
    }

    const conversation = await softDeleteAiConversation(conversationId);
    if (!conversation) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, conversation });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete AI conversation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

