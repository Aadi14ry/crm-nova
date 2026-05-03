import { NextResponse } from 'next/server';

import { getWhatsAppDefaultTargetNumber, getWhatsAppOperationalStatus } from '@/lib/whatsapp/env';
import { requireApiFeature } from '@/lib/users/api-session';

export async function GET() {
  const { unauthorized, forbidden } = await requireApiFeature('whatsapp');
  if (unauthorized) {
    return unauthorized;
  }

  if (forbidden) {
    return forbidden;
  }

  const status = getWhatsAppOperationalStatus();
  const defaultTarget = getWhatsAppDefaultTargetNumber();

  return NextResponse.json({
    ...status,
    defaultTarget,
  });
}
