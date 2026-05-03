import { NextRequest, NextResponse } from 'next/server';

import {
  getDatabaseHeaderStatuses,
  upsertDatabaseHeaderStatuses,
} from '@/lib/crm/whatsapp-database';
import { requireApiFeature } from '@/lib/users/api-session';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function normalizeProfileStatus(value: unknown) {
  if (value === 'Progress' || value === 'Ready') {
    return value;
  }

  return undefined;
}

function normalizeYesNo(value: unknown) {
  if (value === 'Yes' || value === 'No') {
    return value;
  }

  return undefined;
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

    const statuses = await getDatabaseHeaderStatuses(phone);
    return NextResponse.json({ statuses }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch client status.';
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
    const profileStatus = normalizeProfileStatus(body?.profileStatus);
    const paymentStatus = normalizeYesNo(body?.paymentStatus);
    const appliedStatus = normalizeYesNo(body?.appliedStatus);

    if (!phone) {
      return NextResponse.json({ error: 'phone is required.' }, { status: 400 });
    }

    if (!profileStatus && !paymentStatus && !appliedStatus) {
      return NextResponse.json(
        {
          error:
            'At least one status must be provided (profileStatus: Progress|Ready, paymentStatus: Yes|No, appliedStatus: Yes|No).',
        },
        { status: 400 },
      );
    }

    const statuses = await upsertDatabaseHeaderStatuses(phone, {
      profileStatus,
      paymentStatus,
      appliedStatus,
      updatedByUserId: session?.user.id ?? null,
    });

    return NextResponse.json({ statuses }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update client status.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

