import { NextResponse } from 'next/server';

import { getAiOperationalStatus } from '@/lib/ai/env';
import { getAttachmentLimits } from '@/lib/ai/uploads';
import { requireApiFeature } from '@/lib/users/api-session';

export async function GET() {
  const { unauthorized, forbidden } = await requireApiFeature('gemini');
  if (unauthorized) {
    return unauthorized;
  }

  if (forbidden) {
    return forbidden;
  }

  const status = getAiOperationalStatus();

  return NextResponse.json({
    ...status,
    uploads: getAttachmentLimits(),
    streaming: true,
  });
}

