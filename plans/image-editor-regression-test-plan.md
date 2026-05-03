# Image Editor Regression Test Plan

This checklist verifies all critical flows fixed in the recent patch set.

## 1) Format conversion and export matrix

1. Upload/bootstrap a JPG image and open in editor.
2. Select **JPG** format, apply a simple action (e.g., size/original).
   - Expected: preview remains visible.
   - Expected: download works and filename uses `image{n}.jpg`.
3. Select **PNG** format, apply a simple action.
   - Expected: preview remains visible.
   - Expected: download works and filename uses `image{n}.png`.
4. Select **PDF** format, apply format conversion.
   - Expected: no invisible preview.
   - Expected: editor stores image-viewable version.
   - Expected: download/export returns PDF file only at export time.

## 2) Scanner / remove background / edit persistence

1. Run scanner enhancement on a photo.
   - Expected: updated preview visible.
   - Expected: no runtime error.
2. Run remove background.
   - Expected: updated preview visible.
   - Expected: no revision-mismatch crash loop.
3. Run crop and rotate operations after scanner/remove-bg.
   - Expected: all edited outputs remain visible in gallery and preview modal.

## 3) Revision conflict behavior

1. Open same asset in two tabs.
2. Apply action in tab A, then quickly apply conversion in tab B.
   - Expected: conflict returns 409 response.
   - Expected: UI refreshes latest asset state and does not show blank image.
   - Expected: for format conversion flow, retry path succeeds without manual hard refresh when possible.

## 4) Undo/redo conflict and edge behavior

1. Undo until first version.
   - Expected: additional undo returns a controlled 409 with clear message.
2. Redo until last version.
   - Expected: additional redo returns a controlled 409 with clear message.
3. During conflict, ensure preview remains visible (fallback URL path).

## 5) Large file metadata safety

1. Use a large file (or simulated large byte size path) that previously caused integer overflow.
2. Apply action and persist new version.
   - Expected: no `out of range for type integer` error.
   - Expected: repository stores safe metadata; invalid dimensions/byte-size become `NULL` instead of crashing writes.

## 6) API status mapping checks

Verify server responses:

- `404`: asset not found
- `409`: revision conflict / in-progress idempotent action / undo-redo unavailable edge
- `400`: malformed crop or unsupported transform payload scenarios
- `500`: unexpected internal failures only

## 7) SQL migration verification (Neon)

1. Run migration: `plans/neon-image-editor-byte-size-bigint-migration.sql`.
2. Confirm column type:
   - `crm_image_editor_versions.byte_size` is `BIGINT`.
3. Confirm constraint exists and is valid:
   - `crm_image_editor_versions_positive_dims_chk` with positive checks.

## 8) Smoke pass for gallery visibility

1. Edit multiple images in sequence with mixed formats.
2. Reorder via drag/drop.
3. Delete and undo restore.
4. Reopen preview modal on each image.
   - Expected across all steps: no missing/invisible image cards and no blank preview modal.

