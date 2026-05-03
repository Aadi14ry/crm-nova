import { NextRequest, NextResponse } from 'next/server';

import {
  createDatabaseInformationTemplate,
  deleteDatabaseInformationTemplateById,
  getOrCreateDatabaseInformationTemplates,
  updateDatabaseInformationTemplateById,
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

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    const templates = await getOrCreateDatabaseInformationTemplates(phone);
    return NextResponse.json({ templates }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch information templates.';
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
    const templateId = typeof body?.templateId === 'string' ? body.templateId.trim() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const prompt = typeof body?.prompt === 'string' ? body.prompt : '';

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    if (!templateId) {
      return NextResponse.json({ error: 'templateId is required.' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'name is required.' }, { status: 400 });
    }

    const updated = await updateDatabaseInformationTemplateById(phone, {
      templateId,
      name,
      prompt,
      updatedByUserId: session?.user.id ?? null,
    });

    if (!updated) {
      return NextResponse.json(
        { error: 'Template was not found for this client phone.' },
        { status: 404 },
      );
    }

    return NextResponse.json({ template: updated }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update information template.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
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
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const prompt = typeof body?.prompt === 'string' ? body.prompt : '';

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'name is required.' }, { status: 400 });
    }

    const created = await createDatabaseInformationTemplate(phone, {
      name,
      prompt,
      updatedByUserId: session?.user.id ?? null,
    });

    if (!created) {
      return NextResponse.json({ error: 'Failed to create template.' }, { status: 400 });
    }

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create information template.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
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
    const templateId = searchParams.get('templateId')?.trim() ?? '';

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    if (!templateId) {
      return NextResponse.json({ error: 'templateId is required.' }, { status: 400 });
    }

    const deleted = await deleteDatabaseInformationTemplateById(phone, templateId);
    if (!deleted) {
      return NextResponse.json({ error: 'Template was not deleted.' }, { status: 400 });
    }

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete information template.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

