'use client';

import { DashboardShell } from '@/app/components/dashboard-shell';
import { GeminiWorkspace } from '@/app/components/gemini-workspace';

export default function GeminiPage() {
  return (
    <DashboardShell>
      <GeminiWorkspace />
    </DashboardShell>
  );
}
