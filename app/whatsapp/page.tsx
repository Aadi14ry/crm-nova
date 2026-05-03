'use client';

import { DashboardShell } from '@/app/components/dashboard-shell';
import { WhatsAppWorkspace } from '@/app/components/whatsapp-workspace';

export default function WhatsAppPage() {
  return (
    <DashboardShell>
      <WhatsAppWorkspace />
    </DashboardShell>
  );
}
