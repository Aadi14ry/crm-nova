import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

import { getDatabasePoolMax, getResolvedDatabaseUrl } from './persistence-env';

declare global {
  // eslint-disable-next-line no-var
  var __novaAxisWhatsAppPgPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __novaAxisWhatsAppSchemaReady: Promise<void> | undefined;
}

function parsePositiveInt(raw: string | undefined, fallback: number) {
  if (!raw) {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.floor(parsed);
}

function shouldAutoBootstrapSchema() {
  const raw = process.env.NOVAAXIS_AUTO_SCHEMA_SYNC?.trim().toLowerCase();

  if (raw === 'true' || raw === '1' || raw === 'yes' || raw === 'on') {
    return true;
  }

  if (raw === 'false' || raw === '0' || raw === 'no' || raw === 'off') {
    return false;
  }

  return process.env.NODE_ENV !== 'production';
}

export interface QueryDbOptions {
  autoBootstrapSchema?: boolean;
}

function shouldEnsureSchema(options?: QueryDbOptions) {
  return options?.autoBootstrapSchema !== false;
}

function getPool() {
  if (!globalThis.__novaAxisWhatsAppPgPool) {
    const connectionString = getResolvedDatabaseUrl();
    if (!connectionString) {
      throw new Error(
        'Database is not configured. Set DATABASE_URL or PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE.',
      );
    }

    globalThis.__novaAxisWhatsAppPgPool = new Pool({
      connectionString,
      max: getDatabasePoolMax(),
      connectionTimeoutMillis: parsePositiveInt(process.env.DATABASE_CONNECT_TIMEOUT_MS, 8000),
      statement_timeout: parsePositiveInt(process.env.DATABASE_STATEMENT_TIMEOUT_MS, 15000),
      query_timeout: parsePositiveInt(process.env.DATABASE_QUERY_TIMEOUT_MS, 15000),
      idleTimeoutMillis: parsePositiveInt(process.env.DATABASE_IDLE_TIMEOUT_MS, 30000),
      ssl: {
        rejectUnauthorized: false,
      },
    });
  }

  return globalThis.__novaAxisWhatsAppPgPool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS whatsapp_contacts (
  id TEXT PRIMARY KEY,
  phone_e164 TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  profile_photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE whatsapp_contacts
  ADD COLUMN IF NOT EXISTS profile_photo_url TEXT;

CREATE TABLE IF NOT EXISTS whatsapp_conversations (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL REFERENCES whatsapp_contacts(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL UNIQUE,
  last_message_preview TEXT NOT NULL DEFAULT 'No messages yet',
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unread_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_conversations_last_message_at
  ON whatsapp_conversations (last_message_at DESC);

CREATE TABLE IF NOT EXISTS crm_whatsapp_client_statuses (
  phone_e164 TEXT PRIMARY KEY,
  profile_status TEXT NOT NULL DEFAULT 'Progress' CHECK (profile_status IN ('Progress', 'Ready')),
  payment_status TEXT NOT NULL DEFAULT 'No' CHECK (payment_status IN ('Yes', 'No')),
  applied_status TEXT NOT NULL DEFAULT 'No' CHECK (applied_status IN ('Yes', 'No')),
  updated_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_whatsapp_client_statuses_updated_at
  ON crm_whatsapp_client_statuses (updated_at DESC);

CREATE TABLE IF NOT EXISTS crm_information_templates (
  id TEXT PRIMARY KEY,
  phone_e164 TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by_user_id TEXT,
  updated_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (phone_e164, slug)
);

CREATE INDEX IF NOT EXISTS idx_crm_information_templates_phone_sort
  ON crm_information_templates (phone_e164, sort_order ASC, updated_at DESC);

CREATE TABLE IF NOT EXISTS crm_information_notes (
  phone_e164 TEXT NOT NULL,
  template_id TEXT NOT NULL DEFAULT 'general',
  content TEXT NOT NULL DEFAULT '',
  updated_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (phone_e164, template_id)
);

ALTER TABLE crm_information_notes
  ADD COLUMN IF NOT EXISTS template_id TEXT;

UPDATE crm_information_notes
SET template_id = 'general'
WHERE template_id IS NULL;

ALTER TABLE crm_information_notes
  ALTER COLUMN template_id SET DEFAULT 'general';

ALTER TABLE crm_information_notes
  ALTER COLUMN template_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_crm_information_notes_updated_at
  ON crm_information_notes (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_crm_information_notes_phone_template
  ON crm_information_notes (phone_e164, template_id);

INSERT INTO crm_information_templates (
  id,
  phone_e164,
  slug,
  name,
  prompt,
  sort_order,
  created_by_user_id,
  updated_by_user_id,
  created_at,
  updated_at
)
SELECT DISTINCT ON (slug)
  CONCAT('global:', slug) AS id,
  'global' AS phone_e164,
  slug,
  name,
  prompt,
  sort_order,
  created_by_user_id,
  updated_by_user_id,
  COALESCE(created_at, NOW()),
  NOW()
FROM crm_information_templates
WHERE phone_e164 <> 'global'
ORDER BY slug, updated_at DESC, created_at DESC
ON CONFLICT (phone_e164, slug) DO UPDATE
SET
  name = EXCLUDED.name,
  prompt = EXCLUDED.prompt,
  sort_order = EXCLUDED.sort_order,
  updated_by_user_id = EXCLUDED.updated_by_user_id,
  updated_at = NOW();

INSERT INTO crm_information_notes (
  phone_e164,
  template_id,
  content,
  updated_by_user_id,
  created_at,
  updated_at
)
SELECT
  n.phone_e164,
  gt.id AS template_id,
  n.content,
  n.updated_by_user_id,
  n.created_at,
  n.updated_at
FROM crm_information_notes n
JOIN crm_information_templates gt
  ON gt.phone_e164 = 'global'
 AND gt.slug = split_part(n.template_id, ':', 2)
WHERE n.template_id NOT LIKE 'global:%'
  AND n.template_id LIKE '%:%'
ON CONFLICT (phone_e164, template_id) DO UPDATE
SET
  content = EXCLUDED.content,
  updated_by_user_id = EXCLUDED.updated_by_user_id,
  updated_at = GREATEST(crm_information_notes.updated_at, EXCLUDED.updated_at);

DELETE FROM crm_information_notes n
USING crm_information_templates gt
WHERE gt.phone_e164 = 'global'
  AND gt.slug = split_part(n.template_id, ':', 2)
  AND n.template_id NOT LIKE 'global:%'
  AND n.template_id LIKE '%:%';

CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  type TEXT NOT NULL CHECK (
    type IN (
      'text',
      'image',
      'document',
      'audio',
      'video',
      'sticker',
      'contacts',
      'location',
      'unsupported'
    )
  ),
  text TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received')),
  wa_media_id TEXT,
  mime_type TEXT,
  file_name TEXT,
  external_message_id TEXT,
  error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_whatsapp_messages_external_message_id
  ON whatsapp_messages (external_message_id)
  WHERE external_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_conversation_time
  ON whatsapp_messages (conversation_id, timestamp ASC);

CREATE TABLE IF NOT EXISTS whatsapp_media_objects (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL UNIQUE REFERENCES whatsapp_messages(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  external_media_id TEXT,
  mime_type TEXT,
  file_name TEXT,
  file_size_bytes BIGINT,
  s3_bucket TEXT NOT NULL,
  s3_key TEXT NOT NULL UNIQUE,
  sha256 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_media_objects_message_id
  ON whatsapp_media_objects (message_id);

CREATE TABLE IF NOT EXISTS whatsapp_status_events (
  id TEXT PRIMARY KEY,
  external_message_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'received')),
  error TEXT,
  timestamp TIMESTAMPTZ NOT NULL,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_status_events_external_message_id
  ON whatsapp_status_events (external_message_id, timestamp DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ux_whatsapp_status_events_dedupe
  ON whatsapp_status_events (external_message_id, status, timestamp);

CREATE TABLE IF NOT EXISTS whatsapp_webhook_events (
  id TEXT PRIMARY KEY,
  payload_hash TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  processing_error TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TABLE IF EXISTS ai_extraction_audit_runs;
DROP TABLE IF EXISTS ai_extraction_jobs;
DROP TABLE IF EXISTS ai_client_profiles;

CREATE TABLE IF NOT EXISTS ai_chat_conversations (
  id TEXT PRIMARY KEY,
  workspace_key TEXT NOT NULL DEFAULT 'shared',
  title TEXT NOT NULL,
  last_message_preview TEXT NOT NULL DEFAULT 'No messages yet',
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  archived_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS workspace_key TEXT NOT NULL DEFAULT 'shared';

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_ai_chat_conversations_workspace_last_message
  ON ai_chat_conversations (workspace_key, last_message_at DESC)
  WHERE deleted_at IS NULL;

DROP INDEX IF EXISTS idx_ai_chat_conversations_owner_last_message;

ALTER TABLE ai_chat_conversations
  DROP COLUMN IF EXISTS owner_user_id;

CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_chat_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'gemini',
  model TEXT,
  token_usage JSONB NOT NULL DEFAULT '{}'::jsonb,
  latency_ms INTEGER,
  error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'gemini';

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS model TEXT;

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS token_usage JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS latency_ms INTEGER;

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS error TEXT;

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_conversation_created
  ON ai_chat_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_created_desc
  ON ai_chat_messages (created_at DESC);

CREATE TABLE IF NOT EXISTS crm_image_editor_assets (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
  source_message_id TEXT NOT NULL REFERENCES whatsapp_messages(id) ON DELETE CASCADE,
  source_phone_e164 TEXT NOT NULL,
  source_url TEXT NOT NULL,
  original_s3_bucket TEXT,
  original_s3_key TEXT,
  current_version_index INTEGER NOT NULL DEFAULT 0,
  max_version_index INTEGER NOT NULL DEFAULT 0,
  current_revision INTEGER NOT NULL DEFAULT 0,
  selected_dimension_preset TEXT NOT NULL DEFAULT 'original',
  selected_size_preset TEXT NOT NULL DEFAULT 'original',
  selected_format TEXT NOT NULL DEFAULT 'png',
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (conversation_id, source_message_id)
);

CREATE INDEX IF NOT EXISTS idx_crm_image_editor_assets_conversation
  ON crm_image_editor_assets (conversation_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_crm_image_editor_assets_source_phone
  ON crm_image_editor_assets (source_phone_e164);

CREATE TABLE IF NOT EXISTS crm_image_editor_deleted_sources (
  source_message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  source_phone_e164 TEXT NOT NULL,
  deleted_by_user_id TEXT,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_image_editor_deleted_sources_conversation
  ON crm_image_editor_deleted_sources (conversation_id, deleted_at DESC);

CREATE TABLE IF NOT EXISTS crm_image_editor_versions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES crm_image_editor_assets(id) ON DELETE CASCADE,
  version_index INTEGER NOT NULL,
  s3_bucket TEXT NOT NULL,
  s3_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  width_px INTEGER,
  height_px INTEGER,
  byte_size BIGINT,
  action_type TEXT NOT NULL,
  action_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (asset_id, version_index)
);

CREATE INDEX IF NOT EXISTS idx_crm_image_editor_versions_asset_index
  ON crm_image_editor_versions (asset_id, version_index ASC);

CREATE TABLE IF NOT EXISTS crm_image_editor_actions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES crm_image_editor_assets(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  action_type TEXT NOT NULL,
  request_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  output_version_index INTEGER,
  provider_name TEXT,
  provider_latency_ms INTEGER,
  error TEXT,
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (asset_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_crm_image_editor_actions_asset_created
  ON crm_image_editor_actions (asset_id, created_at DESC);
`;

export async function ensureWhatsAppSchema() {
  if (!shouldAutoBootstrapSchema()) {
    return;
  }

  if (!globalThis.__novaAxisWhatsAppSchemaReady) {
    globalThis.__novaAxisWhatsAppSchemaReady = (async () => {
      const pool = getPool();
      await pool.query(SCHEMA_SQL);
    })();
  }

  return globalThis.__novaAxisWhatsAppSchemaReady;
}

export async function queryDb<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
  options?: QueryDbOptions,
): Promise<QueryResult<T>> {
  if (shouldEnsureSchema(options)) {
    await ensureWhatsAppSchema();
  }

  const pool = getPool();
  return pool.query<T>(text, params);
}

export async function queryDbWithClient<T extends QueryResultRow = QueryResultRow>(
  client: PoolClient,
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return client.query<T>(text, params);
}

export async function withDbTransaction<T>(
  runner: (client: PoolClient) => Promise<T>,
  options?: QueryDbOptions,
): Promise<T> {
  if (shouldEnsureSchema(options)) {
    await ensureWhatsAppSchema();
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await runner(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

