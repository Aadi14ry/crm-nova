-- Migration: move image editor version byte_size from INTEGER to BIGINT
-- to support files larger than 2GB and prevent integer overflow errors.

BEGIN;

ALTER TABLE crm_image_editor_versions
  DROP CONSTRAINT IF EXISTS crm_image_editor_versions_positive_dims_chk;

ALTER TABLE crm_image_editor_versions
  ALTER COLUMN byte_size TYPE BIGINT;

ALTER TABLE crm_image_editor_versions
  ADD CONSTRAINT crm_image_editor_versions_positive_dims_chk
  CHECK (
    (width_px IS NULL OR width_px > 0)
    AND (height_px IS NULL OR height_px > 0)
    AND (byte_size IS NULL OR byte_size > 0)
    AND version_index >= 0
  );

COMMIT;

