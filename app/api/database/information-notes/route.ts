import { NextRequest, NextResponse } from 'next/server';

import {
  getDatabaseInformationNote,
  upsertDatabaseInformationNote,
} from '@/lib/crm/whatsapp-database';
import { requireApiFeature } from '@/lib/users/api-session';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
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
    const phone = searchParams.get('phone')?.trim() ?? '';
    const templateId = searchParams.get('templateId')?.trim() ?? 'general';

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    const note = await getDatabaseInformationNote(phone, templateId);
    return NextResponse.json({ note }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch information note.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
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
    const templateId = typeof body?.templateId === 'string' ? body.templateId.trim() : 'general';
    const content = typeof body?.content === 'string' ? body.content : '';

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    const note = await upsertDatabaseInformationNote(phone, {
      templateId,
      content,
      updatedByUserId: session?.user.id ?? null,
    });

    return NextResponse.json({ note }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update information note.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

