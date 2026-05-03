-- Information section + Gemini extract support schema
-- Run this SQL on Neon for:
-- 1) global shared template prompts
-- 2) per-user per-template notepad notes
-- 3) safe migration of legacy template IDs
-- 4) baseline performance indexes used by extract flow

BEGIN;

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

-- Ensure ON CONFLICT (phone_e164, slug) is always backed by a unique index
-- even on older schemas where table-level unique may be missing.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'ux_crm_information_templates_phone_slug'
  ) THEN
    CREATE UNIQUE INDEX ux_crm_information_templates_phone_slug
      ON crm_information_templates (phone_e164, slug);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_crm_information_templates_phone_sort
  ON crm_information_templates (phone_e164, sort_order ASC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_crm_information_templates_phone_slug
  ON crm_information_templates (phone_e164, slug);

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

ALTER TABLE crm_information_notes
  DROP CONSTRAINT IF EXISTS crm_information_notes_pkey;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'crm_information_notes_pkey'
  ) THEN
    ALTER TABLE crm_information_notes
      ADD CONSTRAINT crm_information_notes_pkey PRIMARY KEY (phone_e164, template_id);
  END IF;
END $$;

-- Promote templates into shared global scope.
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

-- Remap legacy per-phone template IDs in notes to global template IDs.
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

CREATE INDEX IF NOT EXISTS idx_crm_information_notes_updated_at
  ON crm_information_notes (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_crm_information_notes_phone_template
  ON crm_information_notes (phone_e164, template_id);

-- Optional safety index for fast per-user note listing (future-proof).
CREATE INDEX IF NOT EXISTS idx_crm_information_notes_phone_updated
  ON crm_information_notes (phone_e164, updated_at DESC);

-- Seed default global templates expected by Information section tabs.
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
VALUES
  ('global:nepal-police', 'global', 'nepal-police', 'Nepal-police', '', 0, NULL, NULL, NOW(), NOW()),
  ('global:nepal-army', 'global', 'nepal-army', 'Nepal-Army', '', 1, NULL, NULL, NOW(), NOW()),
  ('global:sasastra-police', 'global', 'sasastra-police', 'Sasastra-Police', '', 2, NULL, NULL, NOW(), NOW()),
  ('global:kharidar', 'global', 'kharidar', 'Kharidar', '', 3, NULL, NULL, NOW(), NOW()),
  ('global:nayab-suba', 'global', 'nayab-suba', 'Nayab-Suba', '', 4, NULL, NULL, NOW(), NOW()),
  ('global:airport', 'global', 'airport', 'Airport', '', 5, NULL, NULL, NOW(), NOW()),
  ('global:teaching', 'global', 'teaching', 'Teaching', '', 6, NULL, NULL, NOW(), NOW()),
  ('global:loksewa', 'global', 'loksewa', 'Loksewa', '', 7, NULL, NULL, NOW(), NOW()),
  ('global:bankinformation', 'global', 'bankinformation', 'Bankinformation', '', 8, NULL, NULL, NOW(), NOW())
ON CONFLICT (phone_e164, slug) DO NOTHING;

-- Keep sort order stable for seeded templates (idempotent).
UPDATE crm_information_templates
SET
  sort_order = seed.sort_order,
  updated_at = NOW()
FROM (
  VALUES
    ('global', 'nepal-police', 0),
    ('global', 'nepal-army', 1),
    ('global', 'sasastra-police', 2),
    ('global', 'kharidar', 3),
    ('global', 'nayab-suba', 4),
    ('global', 'airport', 5),
    ('global', 'teaching', 6),
    ('global', 'loksewa', 7),
    ('global', 'bankinformation', 8)
) AS seed(phone_e164, slug, sort_order)
WHERE crm_information_templates.phone_e164 = seed.phone_e164
  AND crm_information_templates.slug = seed.slug
  AND crm_information_templates.sort_order <> seed.sort_order;

-- Normalize legacy global template IDs to current global:<slug> format.
-- Safer normalization:
-- if canonical row already exists for slug, remove duplicate non-canonical rows first.
DELETE FROM crm_information_templates t
USING crm_information_templates canonical
WHERE t.phone_e164 = 'global'
  AND canonical.phone_e164 = 'global'
  AND t.slug = canonical.slug
  AND canonical.id = CONCAT('global:', canonical.slug)
  AND t.id <> canonical.id;

UPDATE crm_information_templates
SET
  id = CONCAT('global:', slug),
  phone_e164 = 'global',
  updated_at = NOW()
WHERE phone_e164 = 'global'
  AND id NOT LIKE 'global:%';

-- Create extraction helper index only when whatsapp_messages exists.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'whatsapp_messages'
  ) THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_conversation_extract ON whatsapp_messages (conversation_id, timestamp DESC)';
  END IF;
END $$;

COMMIT;

