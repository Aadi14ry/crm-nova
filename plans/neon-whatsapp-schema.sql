-- Neon PostgreSQL schema for WhatsApp persistence
-- Run this entire script in Neon SQL editor.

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

CREATE INDEX IF NOT EXISTS idx_crm_information_notes_phone_template
  ON crm_information_notes (phone_e164, template_id);

CREATE INDEX IF NOT EXISTS idx_crm_information_notes_updated_at
  ON crm_information_notes (updated_at DESC);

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

