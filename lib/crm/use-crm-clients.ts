'use client';

import {
  createElement,
  createContext,
  useEffect,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { computeDashboardMetrics } from '@/lib/crm/metrics';
import {
  CrmClient,
  IntakeFormValues,
  UploadAssetInput,
} from '@/lib/crm/types';

type UpdateWorkflowInput = {
  workStatus?: CrmClient['service']['workStatus'];
  paymentStatus?: CrmClient['service']['paymentStatus'];
  paidAmount?: number;
  note?: string;
};

type CrmClientsContextValue = {
  clients: CrmClient[];
  metrics: ReturnType<typeof computeDashboardMetrics>;
  isHydrated: boolean;
  refresh: () => Promise<void>;
  createClient: (payload: IntakeFormValues) => Promise<CrmClient | undefined>;
  uploadAssets: (clientId: string, assets: UploadAssetInput[]) => Promise<CrmClient | undefined>;
  updateWorkflow: (clientId: string, patch: UpdateWorkflowInput) => Promise<CrmClient | undefined>;
  resetToMock: () => Promise<CrmClient[]>;
};

const CrmClientsContext = createContext<CrmClientsContextValue | null>(null);

async function parseJsonSafe(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid API response while loading CRM clients.');
  }
}

export function CrmClientsProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState<CrmClient[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch('/api/crm/clients', {
      cache: 'no-store',
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(
        typeof data.error === 'string' ? data.error : 'Failed to refresh CRM clients.',
      );
    }

    const nextClients = Array.isArray(data.clients)
      ? (data.clients as CrmClient[])
      : [];
    setClients(nextClients);
  }, []);

  useEffect(() => {
    let disposed = false;

    const bootstrap = async () => {
      try {
        await refresh();
      } catch {
        if (!disposed) {
          setClients([]);
        }
      } finally {
        if (!disposed) {
          setIsHydrated(true);
        }
      }
    };

    void bootstrap();

    return () => {
      disposed = true;
    };
  }, [refresh]);

  const createClient = useCallback(
    async (payload: IntakeFormValues) => {
      const response = await fetch('/api/crm/clients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to create CRM client.',
        );
      }

      const client = data.client as CrmClient | undefined;
      if (!client) {
        return undefined;
      }

      setClients((current) => [client, ...current.filter((item) => item.id !== client.id)]);
      return client;
    },
    [],
  );

  const uploadAssets = useCallback(
    async (clientId: string, assets: UploadAssetInput[]) => {
      const response = await fetch(`/api/crm/clients/${encodeURIComponent(clientId)}/assets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ assets }),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to upload CRM assets.',
        );
      }

      const client = data.client as CrmClient | undefined;
      if (!client) {
        return undefined;
      }

      setClients((current) =>
        current.map((entry) => (entry.id === client.id ? client : entry)),
      );
      return client;
    },
    [],
  );

  const updateWorkflow = useCallback(
    async (clientId: string, patch: UpdateWorkflowInput) => {
      const response = await fetch(
        `/api/crm/clients/${encodeURIComponent(clientId)}/workflow`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(patch),
        },
      );
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : 'Failed to update CRM workflow.',
        );
      }

      const client = data.client as CrmClient | undefined;
      if (!client) {
        return undefined;
      }

      setClients((current) =>
        current.map((entry) => (entry.id === client.id ? client : entry)),
      );
      return client;
    },
    [],
  );

  const resetToMock = useCallback(async () => {
    const response = await fetch('/api/crm/clients/reset', {
      method: 'POST',
    });
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(
        typeof data.error === 'string' ? data.error : 'Failed to reset CRM clients.',
      );
    }

    const nextClients = Array.isArray(data.clients)
      ? (data.clients as CrmClient[])
      : [];
    setClients(nextClients);
    return nextClients;
  }, []);

  const metrics = useMemo(() => computeDashboardMetrics(clients), [clients]);

  const value = useMemo<CrmClientsContextValue>(
    () => ({
      clients,
      metrics,
      isHydrated,
      refresh,
      createClient,
      uploadAssets,
      updateWorkflow,
      resetToMock,
    }),
    [
      clients,
      createClient,
      isHydrated,
      metrics,
      refresh,
      resetToMock,
      updateWorkflow,
      uploadAssets,
    ],
  );

  return createElement(CrmClientsContext.Provider, { value }, children);
}

export function useCrmClients() {
  const context = useContext(CrmClientsContext);

  if (!context) {
    throw new Error('useCrmClients must be used within CrmClientsProvider');
  }

  return context;
}

