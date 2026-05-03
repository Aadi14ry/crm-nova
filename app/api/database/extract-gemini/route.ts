import { NextRequest, NextResponse } from 'next/server';

import { runExtractGeminiForInformationTemplate } from '@/lib/crm/extract-gemini-service';
import { requireApiFeature } from '@/lib/users/api-session';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function statusForErrorMessage(message: string) {
  const lowered = message.toLowerCase();

  if (
    lowered.includes('phone is required') ||
    lowered.includes('conversationid is required') ||
    lowered.includes('templateid is required') ||
    lowered.includes('template prompt is required') ||
    lowered.includes('phone number must include country code') ||
    lowered.includes('phone number is required')
  ) {
    return 400;
  }

  if (lowered.includes('not found')) {
    return 404;
  }

  if (lowered.includes('gemini')) {
    return 502;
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

    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const conversationId = typeof body?.conversationId === 'string' ? body.conversationId.trim() : '';
    const templateId = typeof body?.templateId === 'string' ? body.templateId.trim() : '';

    const result = await runExtractGeminiForInformationTemplate({
      phone,
      conversationId,
      templateId,
      actorUserId: session?.user.id ?? null,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to run Gemini extraction.';
    return NextResponse.json({ error: message }, { status: statusForErrorMessage(message) });
  }
}

