import { NextResponse } from 'next/server';

import { resetCrmClientsToMock } from '@/lib/crm/repository';
import { requireApiFeature } from '@/lib/users/api-session';

export async function POST() {
  try {
    const authResult = await requireApiFeature('settings');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const clients = await resetCrmClientsToMock();
    return NextResponse.json({ clients }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to reset CRM clients.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

