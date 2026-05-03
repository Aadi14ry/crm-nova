import { DashboardShell } from '@/app/components/dashboard-shell';
import type { DatabaseRecord } from '@/lib/crm/database-types';
import { listWhatsAppDatabaseRecords } from '@/lib/crm/whatsapp-database';
import { DatabasePageClient } from './components/database-page-client';

export const dynamic = 'force-dynamic';

export default async function DatabasePage() {
  let initialData: DatabaseRecord[] = [];

  try {
    initialData = await listWhatsAppDatabaseRecords();
  } catch {
    initialData = [];
  }

  return (
    <DashboardShell>
      <DatabasePageClient initialData={initialData} />
    </DashboardShell>
  );
}
