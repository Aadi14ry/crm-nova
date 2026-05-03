import { NextRequest, NextResponse } from 'next/server';

import { updateCrmClientWorkflow } from '@/lib/crm/repository';
import { requireApiFeature } from '@/lib/users/api-session';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireApiFeature('database');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const { id } = await context.params;
    const body = await request.json();

    const client = await updateCrmClientWorkflow(id, {
      workStatus:
        body?.workStatus === 'pending' || body?.workStatus === 'completed'
          ? body.workStatus
          : undefined,
      paymentStatus:
        body?.paymentStatus === 'unpaid' ||
        body?.paymentStatus === 'half_paid' ||
        body?.paymentStatus === 'fully_paid'
          ? body.paymentStatus
          : undefined,
      paidAmount:
        typeof body?.paidAmount === 'number' && Number.isFinite(body.paidAmount)
          ? body.paidAmount
          : undefined,
      note: typeof body?.note === 'string' ? body.note : undefined,
    });

    if (!client) {
      return NextResponse.json({ error: 'Client not found.' }, { status: 404 });
    }

    return NextResponse.json({ client });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update workflow.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

