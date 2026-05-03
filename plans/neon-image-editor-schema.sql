-- Neon schema for production-grade CRM image editor persistence.
-- Apply with your Neon SQL console / migration pipeline.

CREATE TABLE IF NOT EXISTS crm_image_editor_assets (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  source_message_id TEXT NOT NULL,
  source_phone_e164 TEXT NOT NULL,
  source_url TEXT NOT NULL,
  original_s3_bucket TEXT NOT NULL,
  original_s3_key TEXT NOT NULL,
  current_version_index INTEGER NOT NULL DEFAULT 0,
  max_version_index INTEGER NOT NULL DEFAULT 0,
  current_revision INTEGER NOT NULL DEFAULT 0,
  selected_dimension_preset TEXT NOT NULL DEFAULT 'original',
  selected_size_preset TEXT NOT NULL DEFAULT 'original',
  selected_format TEXT NOT NULL DEFAULT 'png',
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT crm_image_editor_assets_preset_dimension_chk
    CHECK (selected_dimension_preset IN ('original', 'signature', 'photo', 'a4')),
  CONSTRAINT crm_image_editor_assets_preset_size_chk
    CHECK (selected_size_preset IN ('original', '50kb', '150kb', '200kb', '300kb')),
  CONSTRAINT crm_image_editor_assets_selected_format_chk
    CHECK (selected_format IN ('jpg', 'png', 'pdf')),
  CONSTRAINT crm_image_editor_assets_version_range_chk
    CHECK (
      current_version_index >= 0
      AND max_version_index >= 0
      AND current_version_index <= max_version_index
    ),
  CONSTRAINT crm_image_editor_assets_revision_chk
    CHECK (current_revision >= 0),
  CONSTRAINT crm_image_editor_assets_conv_source_uniq
    UNIQUE (conversation_id, source_message_id)
);

CREATE INDEX IF NOT EXISTS crm_image_editor_assets_conversation_idx
  ON crm_image_editor_assets (conversation_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS crm_image_editor_assets_source_phone_idx
  ON crm_image_editor_assets (source_phone_e164, updated_at DESC);

CREATE TABLE IF NOT EXISTS crm_image_editor_versions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES crm_image_editor_assets(id) ON DELETE CASCADE,
  version_index INTEGER NOT NULL,
  s3_bucket TEXT NOT NULL,
  s3_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  width_px INTEGER,
  height_px INTEGER,
  byte_size INTEGER,
  action_type TEXT NOT NULL,
  action_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT crm_image_editor_versions_unique_version
    UNIQUE (asset_id, version_index),
  CONSTRAINT crm_image_editor_versions_positive_dims_chk
    CHECK (
      (width_px IS NULL OR width_px > 0)
      AND (height_px IS NULL OR height_px > 0)
      AND (byte_size IS NULL OR byte_size > 0)
      AND version_index >= 0
    )
);

CREATE INDEX IF NOT EXISTS crm_image_editor_versions_asset_created_idx
  ON crm_image_editor_versions (asset_id, created_at DESC);

CREATE INDEX IF NOT EXISTS crm_image_editor_versions_action_idx
  ON crm_image_editor_versions (action_type, created_at DESC);

CREATE TABLE IF NOT EXISTS crm_image_editor_actions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES crm_image_editor_assets(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  action_type TEXT NOT NULL,
  request_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL,
  output_version_index INTEGER,
  provider_name TEXT,
  provider_latency_ms INTEGER,
  error TEXT,
  created_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT crm_image_editor_actions_status_chk
    CHECK (status IN ('pending', 'succeeded', 'failed')),
  CONSTRAINT crm_image_editor_actions_provider_latency_chk
    CHECK (provider_latency_ms IS NULL OR provider_latency_ms >= 0),
  CONSTRAINT crm_image_editor_actions_unique_idempotency
    UNIQUE (asset_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS crm_image_editor_actions_asset_status_created_idx
  ON crm_image_editor_actions (asset_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS crm_image_editor_actions_type_created_idx
  ON crm_image_editor_actions (action_type, created_at DESC);

