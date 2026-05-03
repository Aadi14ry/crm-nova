import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';

import { mockClients } from '@/lib/crm/mock-data';
import type {
  CrmClient,
  IntakeFormValues,
  TimelineEntry,
  UploadAssetInput,
} from '@/lib/crm/types';
import { queryDb } from '@/lib/whatsapp/db';

declare global {
  // eslint-disable-next-line no-var
  var __novaAxisCrmSchemaReady: Promise<void> | undefined;
}

interface CrmClientRow {
  id: string;
  name: string;
  gmail: string;
  contact_number: string;
  source: CrmClient['source'];
  notes: string;
  created_at: string;
  last_updated_at: string;
  service_type: CrmClient['service']['type'];
  service_fee: number;
  service_work_status: CrmClient['service']['workStatus'];
  service_payment_status: CrmClient['service']['paymentStatus'];
  service_paid_amount: number;
  service_started_at: string;
  service_completed_at: string | null;
}

interface CrmAssetRow {
  id: string;
  client_id: string;
  name: string;
  size: number;
  mime_type: string;
  kind: CrmClient['assets'][number]['kind'];
  preview_url: string;
  uploaded_at: string;
}

interface CrmTimelineRow {
  id: string;
  client_id: string;
  title: string;
  description: string;
  timestamp: string;
  tone: TimelineEntry['tone'];
}

const CRM_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS crm_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  gmail TEXT NOT NULL,
  contact_number TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('whatsapp', 'website_chat', 'referral')),
  notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  last_updated_at TIMESTAMPTZ NOT NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('visa_form', 'online_registration', 'documentation_support', 'embassy_appointment', 'general_form')),
  service_fee INTEGER NOT NULL CHECK (service_fee >= 0),
  service_work_status TEXT NOT NULL CHECK (service_work_status IN ('pending', 'completed')),
  service_payment_status TEXT NOT NULL CHECK (service_payment_status IN ('unpaid', 'half_paid', 'fully_paid')),
  service_paid_amount INTEGER NOT NULL CHECK (service_paid_amount >= 0),
  service_started_at TIMESTAMPTZ NOT NULL,
  service_completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_crm_clients_last_updated
  ON crm_clients (last_updated_at DESC);

CREATE TABLE IF NOT EXISTS crm_client_assets (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES crm_clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size >= 0),
  mime_type TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'document')),
  preview_url TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_crm_assets_client_uploaded
  ON crm_client_assets (client_id, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS crm_client_timeline (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES crm_clients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  tone TEXT NOT NULL CHECK (tone IN ('info', 'success', 'warning'))
);

CREATE INDEX IF NOT EXISTS idx_crm_timeline_client_timestamp
  ON crm_client_timeline (client_id, timestamp DESC);
`;

function randomId(prefix: string) {
  return `${prefix}-${randomUUID()}`;
}

async function ensureCrmSchema() {
  if (!globalThis.__novaAxisCrmSchemaReady) {
    globalThis.__novaAxisCrmSchemaReady = (async () => {
      await queryDb(CRM_SCHEMA_SQL);
    })();
  }

  return globalThis.__novaAxisCrmSchemaReady;
}

async function crmQueryDb<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) {
  await ensureCrmSchema();
  return queryDb<T>(text, params);
}

function toCrmClient(
  row: CrmClientRow,
  assets: CrmClient['assets'],
  timeline: CrmClient['timeline'],
): CrmClient {
  return {
    id: row.id,
    name: row.name,
    gmail: row.gmail,
    contactNumber: row.contact_number,
    source: row.source,
    notes: row.notes,
    createdAt: new Date(row.created_at).toISOString(),
    lastUpdatedAt: new Date(row.last_updated_at).toISOString(),
    service: {
      type: row.service_type,
      fee: Math.max(0, Math.floor(Number(row.service_fee ?? 0))),
      workStatus: row.service_work_status,
      paymentStatus: row.service_payment_status,
      paidAmount: Math.max(0, Math.floor(Number(row.service_paid_amount ?? 0))),
      startedAt: new Date(row.service_started_at).toISOString(),
      ...(row.service_completed_at
        ? { completedAt: new Date(row.service_completed_at).toISOString() }
        : {}),
    },
    assets,
    timeline,
  };
}

function toAsset(row: CrmAssetRow): CrmClient['assets'][number] {
  return {
    id: row.id,
    clientId: row.client_id,
    name: row.name,
    size: Math.max(0, Math.floor(Number(row.size ?? 0))),
    mimeType: row.mime_type,
    kind: row.kind,
    previewUrl: row.preview_url,
    uploadedAt: new Date(row.uploaded_at).toISOString(),
  };
}

function toTimeline(row: CrmTimelineRow): CrmClient['timeline'][number] {
  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title,
    description: row.description,
    timestamp: new Date(row.timestamp).toISOString(),
    tone: row.tone,
  };
}

async function insertClientGraph(client: CrmClient) {
  await crmQueryDb(
    `
      INSERT INTO crm_clients (
        id,
        name,
        gmail,
        contact_number,
        source,
        notes,
        created_at,
        last_updated_at,
        service_type,
        service_fee,
        service_work_status,
        service_payment_status,
        service_paid_amount,
        service_started_at,
        service_completed_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8::timestamptz, $9, $10, $11, $12, $13, $14::timestamptz, $15::timestamptz)
      ON CONFLICT (id) DO NOTHING
    `,
    [
      client.id,
      client.name,
      client.gmail,
      client.contactNumber,
      client.source,
      client.notes,
      client.createdAt,
      client.lastUpdatedAt,
      client.service.type,
      Math.max(0, Math.floor(client.service.fee)),
      client.service.workStatus,
      client.service.paymentStatus,
      Math.max(0, Math.floor(client.service.paidAmount)),
      client.service.startedAt,
      client.service.completedAt ?? null,
    ],
  );

  for (const asset of client.assets) {
    await crmQueryDb(
      `
        INSERT INTO crm_client_assets (
          id,
          client_id,
          name,
          size,
          mime_type,
          kind,
          preview_url,
          uploaded_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
        ON CONFLICT (id) DO NOTHING
      `,
      [
        asset.id,
        asset.clientId,
        asset.name,
        Math.max(0, Math.floor(asset.size)),
        asset.mimeType,
        asset.kind,
        asset.previewUrl,
        asset.uploadedAt,
      ],
    );
  }

  for (const timeline of client.timeline) {
    await crmQueryDb(
      `
        INSERT INTO crm_client_timeline (
          id,
          client_id,
          title,
          description,
          timestamp,
          tone
        )
        VALUES ($1, $2, $3, $4, $5::timestamptz, $6)
        ON CONFLICT (id) DO NOTHING
      `,
      [
        timeline.id,
        timeline.clientId,
        timeline.title,
        timeline.description,
        timeline.timestamp,
        timeline.tone,
      ],
    );
  }
}

async function seedMockClientsIfEmpty() {
  const result = await crmQueryDb<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM crm_clients
    `,
  );

  const count = Number(result.rows[0]?.count ?? '0');
  if (count > 0) {
    return;
  }

  for (const client of mockClients) {
    await insertClientGraph(client);
  }
}

async function getClientById(clientId: string): Promise<CrmClient | null> {
  const clientResult = await crmQueryDb<CrmClientRow>(
    `
      SELECT
        id,
        name,
        gmail,
        contact_number,
        source,
        notes,
        created_at::text,
        last_updated_at::text,
        service_type,
        service_fee,
        service_work_status,
        service_payment_status,
        service_paid_amount,
        service_started_at::text,
        service_completed_at::text
      FROM crm_clients
      WHERE id = $1
      LIMIT 1
    `,
    [clientId],
  );

  const row = clientResult.rows[0];
  if (!row) {
    return null;
  }

  const [assetsResult, timelineResult] = await Promise.all([
    crmQueryDb<CrmAssetRow>(
      `
        SELECT
          id,
          client_id,
          name,
          size,
          mime_type,
          kind,
          preview_url,
          uploaded_at::text
        FROM crm_client_assets
        WHERE client_id = $1
        ORDER BY uploaded_at DESC
      `,
      [clientId],
    ),
    crmQueryDb<CrmTimelineRow>(
      `
        SELECT
          id,
          client_id,
          title,
          description,
          timestamp::text,
          tone
        FROM crm_client_timeline
        WHERE client_id = $1
        ORDER BY timestamp DESC
      `,
      [clientId],
    ),
  ]);

  return toCrmClient(
    row,
    assetsResult.rows.map(toAsset),
    timelineResult.rows.map(toTimeline),
  );
}

export async function listCrmClients(): Promise<CrmClient[]> {
  await seedMockClientsIfEmpty();

  const clientsResult = await crmQueryDb<CrmClientRow>(
    `
      SELECT
        id,
        name,
        gmail,
        contact_number,
        source,
        notes,
        created_at::text,
        last_updated_at::text,
        service_type,
        service_fee,
        service_work_status,
        service_payment_status,
        service_paid_amount,
        service_started_at::text,
        service_completed_at::text
      FROM crm_clients
      ORDER BY last_updated_at DESC, created_at DESC
    `,
  );

  const clientIds = clientsResult.rows.map((row) => row.id);
  if (clientIds.length === 0) {
    return [];
  }

  const [assetsResult, timelineResult] = await Promise.all([
    crmQueryDb<CrmAssetRow>(
      `
        SELECT
          id,
          client_id,
          name,
          size,
          mime_type,
          kind,
          preview_url,
          uploaded_at::text
        FROM crm_client_assets
        WHERE client_id = ANY($1::text[])
        ORDER BY uploaded_at DESC
      `,
      [clientIds],
    ),
    crmQueryDb<CrmTimelineRow>(
      `
        SELECT
          id,
          client_id,
          title,
          description,
          timestamp::text,
          tone
        FROM crm_client_timeline
        WHERE client_id = ANY($1::text[])
        ORDER BY timestamp DESC
      `,
      [clientIds],
    ),
  ]);

  const assetsByClient = new Map<string, CrmClient['assets']>();
  for (const row of assetsResult.rows) {
    const list = assetsByClient.get(row.client_id) ?? [];
    list.push(toAsset(row));
    assetsByClient.set(row.client_id, list);
  }

  const timelineByClient = new Map<string, CrmClient['timeline']>();
  for (const row of timelineResult.rows) {
    const list = timelineByClient.get(row.client_id) ?? [];
    list.push(toTimeline(row));
    timelineByClient.set(row.client_id, list);
  }

  return clientsResult.rows.map((row) =>
    toCrmClient(
      row,
      assetsByClient.get(row.id) ?? [],
      timelineByClient.get(row.id) ?? [],
    ),
  );
}

export async function createCrmClient(payload: IntakeFormValues): Promise<CrmClient> {
  await seedMockClientsIfEmpty();

  const id = randomId('cl');
  const now = new Date().toISOString();

  await crmQueryDb(
    `
      INSERT INTO crm_clients (
        id,
        name,
        gmail,
        contact_number,
        source,
        notes,
        created_at,
        last_updated_at,
        service_type,
        service_fee,
        service_work_status,
        service_payment_status,
        service_paid_amount,
        service_started_at,
        service_completed_at
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        'website_chat',
        'New lead captured from the frontend intake flow.',
        $5::timestamptz,
        $5::timestamptz,
        'general_form',
        1800,
        'pending',
        'unpaid',
        0,
        $5::timestamptz,
        NULL
      )
    `,
    [id, payload.name.trim(), payload.gmail.trim(), payload.contactNumber.trim(), now],
  );

  await crmQueryDb(
    `
      INSERT INTO crm_client_timeline (
        id,
        client_id,
        title,
        description,
        timestamp,
        tone
      )
      VALUES ($1, $2, $3, $4, $5::timestamptz, $6)
    `,
    [
      randomId('tl'),
      id,
      'Client created from intake flow',
      'Basic profile details captured successfully.',
      now,
      'info',
    ],
  );

  const created = await getClientById(id);
  if (!created) {
    throw new Error('Failed to create CRM client.');
  }

  return created;
}

export async function uploadCrmClientAssets(
  clientId: string,
  assets: UploadAssetInput[],
): Promise<CrmClient | null> {
  await seedMockClientsIfEmpty();

  if (assets.length === 0) {
    return getClientById(clientId);
  }

  const existing = await getClientById(clientId);
  if (!existing) {
    return null;
  }

  const now = new Date().toISOString();
  for (const asset of assets) {
    await crmQueryDb(
      `
        INSERT INTO crm_client_assets (
          id,
          client_id,
          name,
          size,
          mime_type,
          kind,
          preview_url,
          uploaded_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
      `,
      [
        randomId('asset'),
        clientId,
        asset.name,
        Math.max(0, Math.floor(asset.size)),
        asset.mimeType,
        asset.kind,
        asset.previewUrl,
        now,
      ],
    );
  }

  await crmQueryDb(
    `
      INSERT INTO crm_client_timeline (
        id,
        client_id,
        title,
        description,
        timestamp,
        tone
      )
      VALUES ($1, $2, $3, $4, $5::timestamptz, 'success')
    `,
    [
      randomId('tl'),
      clientId,
      'Documents uploaded from intake flow',
      `${assets.length} file(s) attached to this client preview.`,
      now,
    ],
  );

  await crmQueryDb(
    `
      UPDATE crm_clients
      SET last_updated_at = $2::timestamptz
      WHERE id = $1
    `,
    [clientId, now],
  );

  return getClientById(clientId);
}

export type UpdateCrmWorkflowInput = {
  workStatus?: CrmClient['service']['workStatus'];
  paymentStatus?: CrmClient['service']['paymentStatus'];
  paidAmount?: number;
  note?: string;
};

export async function updateCrmClientWorkflow(
  clientId: string,
  patch: UpdateCrmWorkflowInput,
): Promise<CrmClient | null> {
  await seedMockClientsIfEmpty();

  const existing = await getClientById(clientId);
  if (!existing) {
    return null;
  }

  const now = new Date().toISOString();
  const nextWorkStatus = patch.workStatus ?? existing.service.workStatus;
  const nextPaymentStatus = patch.paymentStatus ?? existing.service.paymentStatus;
  const nextPaidAmount =
    typeof patch.paidAmount === 'number'
      ? Math.max(0, Math.floor(patch.paidAmount))
      : existing.service.paidAmount;
  const nextCompletedAt =
    nextWorkStatus === 'completed'
      ? existing.service.completedAt ?? now
      : existing.service.completedAt ?? null;

  await crmQueryDb(
    `
      UPDATE crm_clients
      SET
        service_work_status = $2,
        service_payment_status = $3,
        service_paid_amount = $4,
        service_completed_at = $5::timestamptz,
        last_updated_at = $6::timestamptz
      WHERE id = $1
    `,
    [
      clientId,
      nextWorkStatus,
      nextPaymentStatus,
      nextPaidAmount,
      nextCompletedAt,
      now,
    ],
  );

  await crmQueryDb(
    `
      INSERT INTO crm_client_timeline (
        id,
        client_id,
        title,
        description,
        timestamp,
        tone
      )
      VALUES ($1, $2, $3, $4, $5::timestamptz, $6)
    `,
    [
      randomId('tl'),
      clientId,
      'Workflow updated',
      patch.note ?? `Status changed to ${nextWorkStatus}, payment is ${nextPaymentStatus}.`,
      now,
      nextWorkStatus === 'completed'
        ? 'success'
        : nextPaymentStatus === 'unpaid'
          ? 'warning'
          : 'info',
    ],
  );

  return getClientById(clientId);
}

export async function resetCrmClientsToMock(): Promise<CrmClient[]> {
  await ensureCrmSchema();

  await crmQueryDb('DELETE FROM crm_clients');

  for (const client of mockClients) {
    await insertClientGraph(client);
  }

  return listCrmClients();
}

