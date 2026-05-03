import { DashboardShell } from '@/app/components/dashboard-shell';
import { PromptsWorkspace } from '@/app/components/prompts';

export default function PromptsPage() {
  return (
    <DashboardShell>
      <PromptsWorkspace />
    </DashboardShell>
  );
}
