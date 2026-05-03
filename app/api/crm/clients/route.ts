import { NextRequest, NextResponse } from 'next/server';

import {
  createCrmClient,
  listCrmClients,
} from '@/lib/crm/repository';
import { requireApiFeature } from '@/lib/users/api-session';

export async function GET() {
  try {
    const authResult = await requireApiFeature('database');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const clients = await listCrmClients();
    return NextResponse.json({ clients });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load CRM clients.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireApiFeature('database');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const gmail = typeof body?.gmail === 'string' ? body.gmail.trim() : '';
    const contactNumber =
      typeof body?.contactNumber === 'string' ? body.contactNumber.trim() : '';

    if (!name || !gmail || !contactNumber) {
      return NextResponse.json(
        { error: 'name, gmail and contactNumber are required.' },
        { status: 400 },
      );
    }

    const client = await createCrmClient({
      name,
      gmail,
      contactNumber,
    });

    return NextResponse.json({ client }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create CRM client.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

