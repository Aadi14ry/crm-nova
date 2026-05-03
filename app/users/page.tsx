import { DashboardShell } from '@/app/components/dashboard-shell';
import { UsersWorkspace } from '@/app/components/users-workspace';

export default function UsersPage() {
  return (
    <DashboardShell>
      <UsersWorkspace />
    </DashboardShell>
  );
}
