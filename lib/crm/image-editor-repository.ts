import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';

import {
  queryDb,
  queryDbWithClient,
  withDbTransaction,
} from '@/lib/whatsapp/db';
import { getS3Config, getS3MissingConfig } from '@/lib/whatsapp/persistence-env';
import { getPresignedMediaUrl } from '@/lib/whatsapp/s3';

import {
  fetchImageBuffer,
  resolveEditorVersionUrls,
  uploadEditorBinaryToS3,
} from './image-editor-utils';
import type {
  ImageEditorActionResult,
  ImageEditorActionType,
  ImageEditorAssetSummary,
  ImageEditorBootstrapImageInput,
  ImageEditorBootstrapResult,
  ImageEditorDimensionPresetId,
  ImageEditorFormatId,
  ImageEditorPersistDerivedVersionInput,
  ImageEditorProviderActionInput,
  ImageEditorSizePresetId,
  ImageEditorUndoRedoInput,
  ImageEditorVersionSummary,
} from './image-editor-types';

interface EditorAssetRow {
  id: string;
  conversation_id: string;
  source_message_id: string;
  source_phone_e164: string;
  source_url: string;
  original_s3_bucket?: string;
  original_s3_key?: string;
  current_version_index: number;
  max_version_index: number;
  current_revision: number;
  selected_dimension_preset: ImageEditorDimensionPresetId;
  selected_size_preset: ImageEditorSizePresetId;
  selected_format: ImageEditorFormatId;
  created_at: string;
  updated_at: string;
}

interface EditorVersionRow {
  id: string;
  asset_id: string;
  version_index: number;
  s3_bucket: string;
  s3_key: string;
  mime_type: string;
  width_px: number | null;
  height_px: number | null;
  byte_size: number | string | null;
  action_type: ImageEditorActionType;
  action_payload: Record<string, unknown>;
  created_at: string;
}

interface EditorActionRow {
  id: string;
  asset_id: string;
  idempotency_key: string;
  action_type: string;
  request_payload: Record<string, unknown>;
  status: 'pending' | 'succeeded' | 'failed';
  output_version_index: number | null;
  provider_name: string | null;
  provider_latency_ms: number | null;
  error: string | null;
  created_by_user_id: string | null;
}

interface ActionMinimalRow {
  id: string;
  status: 'pending' | 'succeeded' | 'failed';
}

interface ConversationMessageRow {
  id: string;
  conversation_id: string;
  phone_e164: string;
  mime_type: string | null;
  metadata: Record<string, unknown>;
  s3_key: string | null;
}

const INT32_MAX = 2_147_483_647;

function toSafePositiveInt32(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  const normalized = Math.floor(parsed);
  if (normalized <= 0 || normalized > INT32_MAX) {
    return null;
  }

  return normalized;
}

function toSafePositiveByteSize(value: unknown): number | null {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }

  const normalized = Math.floor(parsed);
  if (normalized <= 0 || normalized > Number.MAX_SAFE_INTEGER) {
    return null;
  }

  return normalized;
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function firstString(values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
}

function inferMediaUrlFromMetadata(metadata: unknown) {
  const obj = asObject(metadata);
  if (!obj) {
    return undefined;
  }

  const nested = asObject(obj.media);
  return firstString([
    obj.mediaViewUrl,
    obj.mediaUrl,
    obj.mediaDownloadUrl,
    obj.url,
    obj.imageUrl,
    nested?.viewUrl,
    nested?.downloadUrl,
    nested?.url,
  ]);
}

function inferMimeTypeFromFile(bytes: Buffer) {
  if (bytes.length >= 4) {
    const pdf = bytes.toString('ascii', 0, 4);
    if (pdf === '%PDF') {
      return 'application/pdf';
    }
  }

  if (bytes.length >= 8) {
    const pngHeader = [0x89, 0x50, 0x4e, 0x47];
    if (pngHeader.every((value, index) => bytes[index] === value)) {
      return 'image/png';
    }
  }

  if (bytes.length >= 3) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
  }

  if (bytes.length >= 12) {
    const riff = bytes.toString('ascii', 0, 4);
    const webp = bytes.toString('ascii', 8, 12);
    if (riff === 'RIFF' && webp === 'WEBP') {
      return 'image/webp';
    }
  }

  return 'application/octet-stream';
}

async function readImageDimensions(binary: Buffer): Promise<{ width: number | null; height: number | null }> {
  const mimeType = inferMimeTypeFromFile(binary);

  if (mimeType === 'application/pdf' || !mimeType.startsWith('image/')) {
    return { width: null, height: null };
  }

  if (mimeType === 'image/png') {
    if (binary.length < 24) {
      return { width: null, height: null };
    }

    const width = binary.readUInt32BE(16);
    const height = binary.readUInt32BE(20);
    return {
      width: toSafePositiveInt32(width),
      height: toSafePositiveInt32(height),
    };
  }

  if (mimeType === 'image/jpeg') {
    let offset = 2;

    while (offset < binary.length - 9) {
      if (binary[offset] !== 0xff) {
        offset += 1;
        continue;
      }

      const marker = binary[offset + 1];
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }

      const blockLength = binary.readUInt16BE(offset + 2);
      const isSofMarker =
        marker === 0xc0 ||
        marker === 0xc1 ||
        marker === 0xc2 ||
        marker === 0xc3 ||
        marker === 0xc5 ||
        marker === 0xc6 ||
        marker === 0xc7 ||
        marker === 0xc9 ||
        marker === 0xca ||
        marker === 0xcb ||
        marker === 0xcd ||
        marker === 0xce ||
        marker === 0xcf;

      if (isSofMarker) {
        const height = binary.readUInt16BE(offset + 5);
        const width = binary.readUInt16BE(offset + 7);
        return {
          width: toSafePositiveInt32(width),
          height: toSafePositiveInt32(height),
        };
      }

      offset += 2 + blockLength;
    }

    return { width: null, height: null };
  }

  if (mimeType === 'image/webp') {
    if (binary.length >= 30 && binary.toString('ascii', 12, 16) === 'VP8X') {
      const widthMinusOne = binary.readUIntLE(24, 3);
      const heightMinusOne = binary.readUIntLE(27, 3);
      return {
        width: toSafePositiveInt32(widthMinusOne + 1),
        height: toSafePositiveInt32(heightMinusOne + 1),
      };
    }

    return { width: null, height: null };
  }

  return { width: null, height: null };
}

function preferredMimeFromContentOrSource(options: {
  declaredMime: string | null;
  inferredMime: string;
}) {
  if (options.declaredMime && options.declaredMime.startsWith('image/')) {
    return options.declaredMime;
  }

  return options.inferredMime;
}

function editorFileName(options: {
  assetId: string;
  versionIndex: number;
  mimeType: string;
}) {
  const ext =
    options.mimeType === 'image/jpeg'
      ? 'jpg'
      : options.mimeType === 'image/png'
        ? 'png'
        : options.mimeType === 'application/pdf'
          ? 'pdf'
          : options.mimeType === 'image/webp'
            ? 'webp'
            : 'bin';

  return `${options.assetId}-v${options.versionIndex}.${ext}`;
}

async function mapVersionToSummary(
  row: EditorVersionRow,
  fallbackSourceUrl?: string,
): Promise<ImageEditorVersionSummary> {
  const fileName = editorFileName({
    assetId: row.asset_id,
    versionIndex: row.version_index,
    mimeType: row.mime_type,
  });

  const s3Configured = getS3MissingConfig().length === 0;
  let urls: { viewUrl: string; downloadUrl: string };

  if (s3Configured) {
    try {
      urls = await resolveEditorVersionUrls({
        bucket: row.s3_bucket,
        key: row.s3_key,
        mimeType: row.mime_type,
        fileName,
      });
    } catch {
      urls = {
        viewUrl: fallbackSourceUrl ?? '',
        downloadUrl: fallbackSourceUrl ?? '',
      };
    }
  } else {
    urls = {
      viewUrl: fallbackSourceUrl ?? '',
      downloadUrl: fallbackSourceUrl ?? '',
    };
  }

  return {
    index: row.version_index,
    mimeType: row.mime_type,
    widthPx: row.width_px,
    heightPx: row.height_px,
    byteSize: toSafePositiveByteSize(row.byte_size),
    viewUrl: urls.viewUrl,
    downloadUrl: urls.downloadUrl,
    actionType: row.action_type,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

async function mapAssetToSummary(asset: EditorAssetRow): Promise<ImageEditorAssetSummary> {
  const versionResult = await queryDb<EditorVersionRow>(
    `
      SELECT
        v.id,
        v.asset_id,
        v.version_index,
        v.s3_bucket,
        v.s3_key,
        v.mime_type,
        v.width_px,
        v.height_px,
        v.byte_size,
        v.action_type,
        v.action_payload,
        v.created_at::text
      FROM crm_image_editor_versions v
      WHERE v.asset_id = $1
        AND v.version_index = $2
      LIMIT 1
    `,
    [asset.id, asset.current_version_index],
  );

  const version = versionResult.rows[0];
  if (!version) {
    throw new Error('Editor version pointer is out of sync for asset.');
  }

  return {
    id: asset.id,
    conversationId: asset.conversation_id,
    sourceMessageId: asset.source_message_id,
    sourcePhoneE164: asset.source_phone_e164,
    sourceUrl: asset.source_url,
    currentRevision: Number(asset.current_revision),
    currentVersionIndex: Number(asset.current_version_index),
    maxVersionIndex: Number(asset.max_version_index),
    canUndo: Number(asset.current_version_index) > 0,
    canRedo: Number(asset.current_version_index) < Number(asset.max_version_index),
    selectedDimensionPreset: asset.selected_dimension_preset,
    selectedSizePreset: asset.selected_size_preset,
    selectedFormat: asset.selected_format,
    currentVersion: await mapVersionToSummary(version, asset.source_url),
  };
}

async function getAssetRowForUpdate(assetId: string, client?: PoolClient) {
  if (!client) {
    const result = await queryDb<EditorAssetRow>(
      `
        SELECT
          a.id,
          a.conversation_id,
          a.source_message_id,
          a.source_phone_e164,
          a.source_url,
          a.original_s3_bucket,
          a.original_s3_key,
          a.current_version_index,
          a.max_version_index,
          a.current_revision,
          a.selected_dimension_preset,
          a.selected_size_preset,
          a.selected_format,
          a.created_at::text,
          a.updated_at::text
        FROM crm_image_editor_assets a
        WHERE a.id = $1
        LIMIT 1
      `,
      [assetId],
    );

    return result.rows[0] ?? null;
  }

  const result = await queryDbWithClient<EditorAssetRow>(
    client,
    `
      SELECT
        a.id,
        a.conversation_id,
        a.source_message_id,
        a.source_phone_e164,
        a.source_url,
        a.original_s3_bucket,
        a.original_s3_key,
        a.current_version_index,
        a.max_version_index,
        a.current_revision,
        a.selected_dimension_preset,
        a.selected_size_preset,
        a.selected_format,
        a.created_at::text,
        a.updated_at::text
      FROM crm_image_editor_assets a
      WHERE a.id = $1
      LIMIT 1
      FOR UPDATE
    `,
    [assetId],
  );

  return result.rows[0] ?? null;
}

async function fetchConversationImageMessage(conversationId: string, sourceMessageId: string) {
  const result = await queryDb<ConversationMessageRow>(
    `
      SELECT
        m.id,
        m.conversation_id,
        m.phone_e164,
        m.mime_type,
        m.metadata,
        mo.s3_key
      FROM whatsapp_messages m
      LEFT JOIN whatsapp_media_objects mo ON mo.message_id = m.id
      WHERE m.conversation_id = $1
        AND m.id = $2
        AND m.direction = 'inbound'
        AND m.type = 'image'
      LIMIT 1
    `,
    [conversationId, sourceMessageId],
  );

  return result.rows[0] ?? null;
}

function assertPresetOrDefault<T extends string>(input: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof input !== 'string') {
    return fallback;
  }

  if (allowed.includes(input as T)) {
    return input as T;
  }

  return fallback;
}

const ALLOWED_DIMENSION_PRESETS: readonly ImageEditorDimensionPresetId[] = [
  'original',
  'signature',
  'photo',
  'a4',
] as const;

const ALLOWED_SIZE_PRESETS: readonly ImageEditorSizePresetId[] = [
  'original',
  '50kb',
  '150kb',
  '200kb',
  '300kb',
] as const;

const ALLOWED_FORMATS: readonly ImageEditorFormatId[] = ['jpg', 'png', 'pdf'] as const;

async function ensureEditorAssetBySource(options: {
  conversationId: string;
  source: ImageEditorBootstrapImageInput;
  actorUserId: string;
}) {
  const existing = await queryDb<EditorAssetRow>(
    `
    SELECT
      a.id,
      a.conversation_id,
      a.source_message_id,
      a.source_phone_e164,
      a.source_url,
      a.original_s3_bucket,
      a.original_s3_key,
      a.current_version_index,
      a.max_version_index,
      a.current_revision,
      a.selected_dimension_preset,
      a.selected_size_preset,
        a.selected_format,
        a.created_at::text,
        a.updated_at::text
      FROM crm_image_editor_assets a
      WHERE a.conversation_id = $1
        AND a.source_message_id = $2
      LIMIT 1
    `,
    [options.conversationId, options.source.sourceMessageId],
  );

  const existingRow = existing.rows[0];
  if (existingRow) {
    return existingRow;
  }

  const message = await fetchConversationImageMessage(options.conversationId, options.source.sourceMessageId);
  if (!message) {
    throw new Error('Invalid source message for image editor bootstrap.');
  }

  let sourceUrlFromS3: string | undefined;
  if (message.s3_key) {
    try {
      sourceUrlFromS3 = await getPresignedMediaUrl(message.s3_key, {
        contentType: message.mime_type ?? undefined,
      });
    } catch {
      sourceUrlFromS3 = undefined;
    }
  }

  const sourceUrlFromMetadata = inferMediaUrlFromMetadata(message.metadata);
  const sourceUrl =
    sourceUrlFromS3 ||
    sourceUrlFromMetadata ||
    options.source.sourceUrl.trim() ||
    (() => {
      throw new Error('Source image URL is missing for image editor bootstrap.');
    })();

  const assetId = randomUUID();
  const versionId = randomUUID();

  let sourceBinary: Buffer | null = null;
  let mimeType = message.mime_type?.startsWith('image/') ? message.mime_type : 'image/png';
  let dimensions: { width: number | null; height: number | null } = {
    width: null,
    height: null,
  };
  let sourceByteSize: number | null = null;

  const hydrateSourceMetadata = async () => {
    const sourceResponse = await fetchImageBuffer(sourceUrl);
    sourceBinary = sourceResponse.buffer;
    const inferredMime = inferMimeTypeFromFile(sourceResponse.buffer);
    mimeType = preferredMimeFromContentOrSource({
      declaredMime: message.mime_type,
      inferredMime,
    });
    dimensions = await readImageDimensions(sourceResponse.buffer);
    sourceByteSize = sourceResponse.buffer.length;
  };

  const hasS3Config = getS3MissingConfig().length === 0;

  let initialStorage: { bucket: string; key: string };
  if (message.s3_key && hasS3Config) {
    try {
      await hydrateSourceMetadata();
    } catch {
      // Non-fatal: if original media already exists in S3, we can bootstrap
      // without downloading bytes immediately.
    }

    initialStorage = {
      bucket: getS3Config().bucket,
      key: message.s3_key,
    };
  } else {
    await hydrateSourceMetadata();

    if (!sourceBinary) {
      throw new Error('Failed to fetch source image for image editor bootstrap.');
    }

    initialStorage = await uploadEditorBinaryToS3({
      assetId,
      versionIndex: 0,
      binary: sourceBinary,
      mimeType,
      sourcePhoneE164: options.source.sourcePhoneE164,
    });
  }

  await withDbTransaction(async (client) => {
    await queryDbWithClient(
      client,
      `
        INSERT INTO crm_image_editor_assets (
          id,
          conversation_id,
          source_message_id,
          source_phone_e164,
          source_url,
          original_s3_bucket,
          original_s3_key,
          current_version_index,
          max_version_index,
          current_revision,
          selected_dimension_preset,
          selected_size_preset,
          selected_format,
          created_by_user_id,
          created_at,
          updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 0, 0, 'original', 'original', 'png', $8, NOW(), NOW())
        ON CONFLICT (conversation_id, source_message_id)
        DO NOTHING
      `,
      [
        assetId,
        options.conversationId,
        options.source.sourceMessageId,
        options.source.sourcePhoneE164,
        sourceUrl,
        initialStorage.bucket,
        initialStorage.key,
        options.actorUserId,
      ],
    );

    const maybeCreated = await queryDbWithClient<EditorAssetRow>(
      client,
      `
        SELECT
          a.id,
          a.conversation_id,
          a.source_message_id,
          a.source_phone_e164,
          a.source_url,
          a.current_version_index,
          a.max_version_index,
          a.current_revision,
          a.selected_dimension_preset,
          a.selected_size_preset,
          a.selected_format,
          a.created_at::text,
          a.updated_at::text
        FROM crm_image_editor_assets a
        WHERE a.conversation_id = $1
          AND a.source_message_id = $2
        LIMIT 1
        FOR UPDATE
      `,
      [options.conversationId, options.source.sourceMessageId],
    );

    const createdRow = maybeCreated.rows[0];
    if (!createdRow) {
      throw new Error('Failed to create image editor asset.');
    }

    const existingVersion = await queryDbWithClient<EditorVersionRow>(
      client,
      `
        SELECT
          v.id,
          v.asset_id,
          v.version_index,
          v.s3_bucket,
          v.s3_key,
          v.mime_type,
          v.width_px,
          v.height_px,
          v.byte_size,
          v.action_type,
          v.action_payload,
          v.created_at::text
        FROM crm_image_editor_versions v
        WHERE v.asset_id = $1
          AND v.version_index = 0
        LIMIT 1
      `,
      [createdRow.id],
    );

    if (existingVersion.rows[0]) {
      return;
    }

    const persistedSourceWidth = toSafePositiveInt32(dimensions.width);
    const persistedSourceHeight = toSafePositiveInt32(dimensions.height);
    const persistedSourceByteSize = toSafePositiveByteSize(sourceByteSize);

    await queryDbWithClient(
      client,
      `
        INSERT INTO crm_image_editor_versions (
          id,
          asset_id,
          version_index,
          s3_bucket,
          s3_key,
          mime_type,
          width_px,
          height_px,
          byte_size,
          action_type,
          action_payload,
          created_by_user_id,
          created_at
        )
        VALUES ($1, $2, 0, $3, $4, $5, $6, $7, $8, 'original', '{}'::jsonb, $9, NOW())
      `,
      [
        versionId,
        createdRow.id,
        initialStorage.bucket,
        initialStorage.key,
        mimeType,
        persistedSourceWidth,
        persistedSourceHeight,
        persistedSourceByteSize,
        options.actorUserId,
      ],
    );
  });

  const createdAsset = await queryDb<EditorAssetRow>(
    `
      SELECT
        a.id,
        a.conversation_id,
        a.source_message_id,
        a.source_phone_e164,
        a.source_url,
        a.current_version_index,
        a.max_version_index,
        a.current_revision,
        a.selected_dimension_preset,
        a.selected_size_preset,
        a.selected_format,
        a.created_at::text,
        a.updated_at::text
      FROM crm_image_editor_assets a
      WHERE a.conversation_id = $1
        AND a.source_message_id = $2
      LIMIT 1
    `,
    [options.conversationId, options.source.sourceMessageId],
  );

  const created = createdAsset.rows[0];
  if (!created) {
    throw new Error('Failed to read image editor asset after creation.');
  }

  return created;
}

export async function bootstrapImageEditorAssets(options: {
  conversationId: string;
  images: ImageEditorBootstrapImageInput[];
  actorUserId: string;
}): Promise<ImageEditorBootstrapResult> {
  const assets: ImageEditorAssetSummary[] = [];

  for (const image of options.images) {
    const ensured = await ensureEditorAssetBySource({
      conversationId: options.conversationId,
      source: image,
      actorUserId: options.actorUserId,
    });

    assets.push(await mapAssetToSummary(ensured));
  }

  return {
    assets,
  };
}

async function persistVersionWithHistory(options: {
  assetId: string;
  actionType: ImageEditorActionType;
  actionPayload: Record<string, unknown>;
  idempotencyKey?: string;
  binary: Buffer;
  mimeType: string;
  widthPx: number | null;
  heightPx: number | null;
  actorUserId: string;
  expectedRevision: number;
  selectedDimensionPreset?: ImageEditorDimensionPresetId;
  selectedSizePreset?: ImageEditorSizePresetId;
  selectedFormat?: ImageEditorFormatId;
}) {
  return withDbTransaction(async (client) => {
    const asset = await getAssetRowForUpdate(options.assetId, client);

    if (!asset) {
      throw new Error('Image editor asset not found.');
    }

    if (Number(asset.current_revision) !== Number(options.expectedRevision)) {
      throw new Error('Image editor asset changed by another user. Please refresh and try again.');
    }

    let actionRecord: EditorActionRow | null = null;
    if (options.idempotencyKey) {
      const existingAction = await queryDbWithClient<EditorActionRow>(
        client,
        `
          SELECT
            a.id,
            a.asset_id,
            a.idempotency_key,
            a.action_type,
            a.request_payload,
            a.status,
            a.output_version_index,
            a.provider_name,
            a.provider_latency_ms,
            a.error,
            a.created_by_user_id
          FROM crm_image_editor_actions a
          WHERE a.asset_id = $1
            AND a.idempotency_key = $2
          LIMIT 1
          FOR UPDATE
        `,
        [asset.id, options.idempotencyKey],
      );

      actionRecord = existingAction.rows[0] ?? null;
      if (actionRecord?.status === 'succeeded') {
        return {
          assetId: asset.id,
          replayed: true,
        };
      }

      if (actionRecord?.status === 'pending') {
        throw new Error('Action with this idempotency key is already in progress.');
      }

      if (!actionRecord) {
        const actionId = randomUUID();
        await queryDbWithClient(
          client,
          `
            INSERT INTO crm_image_editor_actions (
              id,
              asset_id,
              idempotency_key,
              action_type,
              request_payload,
              status,
              output_version_index,
              provider_name,
              provider_latency_ms,
              error,
              created_by_user_id,
              created_at,
              updated_at
            )
            VALUES ($1, $2, $3, $4, $5::jsonb, 'pending', NULL, NULL, NULL, NULL, $6, NOW(), NOW())
          `,
          [
            actionId,
            asset.id,
            options.idempotencyKey,
            options.actionType,
            JSON.stringify(options.actionPayload),
            options.actorUserId,
          ],
        );

        actionRecord = {
          id: actionId,
          asset_id: asset.id,
          idempotency_key: options.idempotencyKey,
          action_type: options.actionType,
          request_payload: options.actionPayload,
          status: 'pending',
          output_version_index: null,
          provider_name: null,
          provider_latency_ms: null,
          error: null,
          created_by_user_id: options.actorUserId,
        };
      } else {
        await queryDbWithClient(
          client,
          `
            UPDATE crm_image_editor_actions
            SET
              status = 'pending',
              error = NULL,
              action_type = $2,
              request_payload = $3::jsonb,
              updated_at = NOW()
            WHERE id = $1
          `,
          [actionRecord.id, options.actionType, JSON.stringify(options.actionPayload)],
        );
      }
    }

    await queryDbWithClient(
      client,
      `
        DELETE FROM crm_image_editor_versions
        WHERE asset_id = $1
          AND version_index > $2
      `,
      [asset.id, asset.current_version_index],
    );

    const nextVersionIndex = Number(asset.current_version_index) + 1;
    const nextRevision = Number(asset.current_revision) + 1;

    const s3Saved = await uploadEditorBinaryToS3({
      assetId: asset.id,
      versionIndex: nextVersionIndex,
      binary: options.binary,
      mimeType: options.mimeType,
      originalS3Key: asset.original_s3_key,
      sourcePhoneE164: asset.source_phone_e164,
    });

    const versionId = randomUUID();
    const persistedWidthPx = toSafePositiveInt32(options.widthPx);
    const persistedHeightPx = toSafePositiveInt32(options.heightPx);
    const persistedByteSize = toSafePositiveByteSize(options.binary.length);

    await queryDbWithClient(
      client,
      `
        INSERT INTO crm_image_editor_versions (
          id,
          asset_id,
          version_index,
          s3_bucket,
          s3_key,
          mime_type,
          width_px,
          height_px,
          byte_size,
          action_type,
          action_payload,
          created_by_user_id,
          created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, NOW())
      `,
      [
        versionId,
        asset.id,
        nextVersionIndex,
        s3Saved.bucket,
        s3Saved.key,
        options.mimeType,
        persistedWidthPx,
        persistedHeightPx,
        persistedByteSize,
        options.actionType,
        JSON.stringify(options.actionPayload),
        options.actorUserId,
      ],
    );

    await queryDbWithClient(
      client,
      `
        UPDATE whatsapp_media_objects
        SET
          s3_bucket = $2,
          s3_key = $3,
          mime_type = $4,
          file_size_bytes = $5
        WHERE message_id = $1
      `,
      [asset.source_message_id, s3Saved.bucket, s3Saved.key, options.mimeType, persistedByteSize],
    );

    const selectedDimensionPreset = assertPresetOrDefault(
      options.selectedDimensionPreset ?? asset.selected_dimension_preset,
      ALLOWED_DIMENSION_PRESETS,
      asset.selected_dimension_preset,
    );
    const selectedSizePreset = assertPresetOrDefault(
      options.selectedSizePreset ?? asset.selected_size_preset,
      ALLOWED_SIZE_PRESETS,
      asset.selected_size_preset,
    );
    const selectedFormat = assertPresetOrDefault(
      options.selectedFormat ?? asset.selected_format,
      ALLOWED_FORMATS,
      asset.selected_format,
    );

    await queryDbWithClient(
      client,
      `
        UPDATE crm_image_editor_assets
        SET
          current_version_index = $2,
          max_version_index = $2,
          current_revision = $3,
          selected_dimension_preset = $4,
          selected_size_preset = $5,
          selected_format = $6,
          updated_at = NOW()
        WHERE id = $1
      `,
      [
        asset.id,
        nextVersionIndex,
        nextRevision,
        selectedDimensionPreset,
        selectedSizePreset,
        selectedFormat,
      ],
    );

    if (actionRecord) {
      await queryDbWithClient(
        client,
        `
          UPDATE crm_image_editor_actions
          SET
            status = 'succeeded',
            output_version_index = $2,
            provider_name = COALESCE(provider_name, 'client-local'),
            provider_latency_ms = COALESCE(provider_latency_ms, 0),
            error = NULL,
            updated_at = NOW()
          WHERE id = $1
        `,
        [actionRecord.id, nextVersionIndex],
      );
    }

    return {
      assetId: asset.id,
      replayed: false,
    };
  });
}

export async function persistDerivedEditorVersion(
  input: ImageEditorPersistDerivedVersionInput,
): Promise<ImageEditorActionResult> {
  const dimensions = await readImageDimensions(input.binary);

  await persistVersionWithHistory({
    assetId: input.assetId,
    actionType: input.actionType,
    actionPayload: input.actionPayload ?? {},
    idempotencyKey: input.idempotencyKey,
    binary: input.binary,
    mimeType: input.mimeType,
    widthPx: input.widthPx ?? dimensions.width,
    heightPx: input.heightPx ?? dimensions.height,
    actorUserId: input.actorUserId,
    expectedRevision: input.expectedRevision,
    selectedDimensionPreset: input.selectedDimensionPreset,
    selectedSizePreset: input.selectedSizePreset,
    selectedFormat: input.selectedFormat,
  });

  const refreshedAsset = await getAssetRowForUpdate(input.assetId);
  if (!refreshedAsset) {
    throw new Error('Failed to load updated image editor asset.');
  }

  return {
    asset: await mapAssetToSummary(refreshedAsset),
  };
}

export async function registerPendingProviderAction(input: ImageEditorProviderActionInput) {
  return withDbTransaction(async (client) => {
    const asset = await getAssetRowForUpdate(input.assetId, client);

    if (!asset) {
      throw new Error('Image editor asset not found.');
    }

    if (Number(asset.current_revision) !== Number(input.expectedRevision)) {
      throw new Error('Image editor asset changed by another user. Please refresh and try again.');
    }

    const existing = await queryDbWithClient<EditorActionRow>(
      client,
      `
        SELECT
          a.id,
          a.asset_id,
          a.idempotency_key,
          a.action_type,
          a.request_payload,
          a.status,
          a.output_version_index,
          a.provider_name,
          a.provider_latency_ms,
          a.error,
          a.created_by_user_id
        FROM crm_image_editor_actions a
        WHERE a.asset_id = $1
          AND a.idempotency_key = $2
        LIMIT 1
      `,
      [asset.id, input.idempotencyKey],
    );

    if (existing.rows[0]) {
      return {
        actionId: existing.rows[0].id,
        alreadyExists: true,
        status: existing.rows[0].status,
      };
    }

    const actionId = randomUUID();
    await queryDbWithClient(
      client,
      `
        INSERT INTO crm_image_editor_actions (
          id,
          asset_id,
          idempotency_key,
          action_type,
          request_payload,
          status,
          output_version_index,
          provider_name,
          provider_latency_ms,
          error,
          created_by_user_id,
          created_at,
          updated_at
        )
        VALUES ($1, $2, $3, $4, $5::jsonb, 'pending', NULL, NULL, NULL, NULL, $6, NOW(), NOW())
      `,
      [
        actionId,
        asset.id,
        input.idempotencyKey,
        input.actionType,
        JSON.stringify({
          expectedRevision: input.expectedRevision,
          selectedDimensionPreset: input.selectedDimensionPreset,
          selectedSizePreset: input.selectedSizePreset,
          selectedFormat: input.selectedFormat,
        }),
        input.actorUserId,
      ],
    );

    return {
      actionId,
      alreadyExists: false,
      status: 'pending' as const,
    };
  });
}

export async function getEditorActionByIdempotency(options: {
  assetId: string;
  idempotencyKey: string;
}) {
  const action = await queryDb<ActionMinimalRow>(
    `
      SELECT
        a.id,
        a.status
      FROM crm_image_editor_actions a
      WHERE a.asset_id = $1
        AND a.idempotency_key = $2
      LIMIT 1
    `,
    [options.assetId, options.idempotencyKey],
  );

  return action.rows[0] ?? null;
}

export async function completeProviderAction(options: {
  actionId: string;
  assetId: string;
  expectedRevision: number;
  actionType: Extract<ImageEditorActionType, 'remove-background' | 'scanner-enhance'>;
  binary: Buffer;
  mimeType: string;
  actorUserId: string;
  selectedDimensionPreset?: ImageEditorDimensionPresetId;
  selectedSizePreset?: ImageEditorSizePresetId;
  selectedFormat?: ImageEditorFormatId;
  providerName: string;
  providerLatencyMs: number;
}): Promise<ImageEditorActionResult> {
  const dimensions = await readImageDimensions(options.binary);

  const persisted = await persistVersionWithHistory({
    assetId: options.assetId,
    actionType: options.actionType,
    actionPayload: {
      providerName: options.providerName,
      providerLatencyMs: options.providerLatencyMs,
    },
    binary: options.binary,
    mimeType: options.mimeType,
    widthPx: dimensions.width,
    heightPx: dimensions.height,
    actorUserId: options.actorUserId,
    expectedRevision: options.expectedRevision,
    selectedDimensionPreset: options.selectedDimensionPreset,
    selectedSizePreset: options.selectedSizePreset,
    selectedFormat: options.selectedFormat,
  });

  const latestAsset = await getAssetRowForUpdate(options.assetId);
  if (!latestAsset) {
    throw new Error('Unable to read image editor asset after provider action completion.');
  }

  await queryDb(
    `
      UPDATE crm_image_editor_actions
      SET
        status = 'succeeded',
        output_version_index = $2,
        provider_name = $3,
        provider_latency_ms = $4,
        error = NULL,
        updated_at = NOW()
      WHERE id = $1
    `,
    [
      options.actionId,
      latestAsset.current_version_index,
      options.providerName,
      options.providerLatencyMs,
    ],
  );

  return {
    asset: await mapAssetToSummary(latestAsset),
  };
}

export async function failProviderAction(options: {
  actionId: string;
  error: string;
  providerName: string;
  providerLatencyMs: number;
}) {
  await queryDb(
    `
      UPDATE crm_image_editor_actions
      SET
        status = 'failed',
        error = $2,
        provider_name = $3,
        provider_latency_ms = $4,
        updated_at = NOW()
      WHERE id = $1
    `,
    [options.actionId, options.error, options.providerName, options.providerLatencyMs],
  );
}

export async function updateEditorAssetPreferences(options: {
  assetId: string;
  expectedRevision: number;
  selectedDimensionPreset?: ImageEditorDimensionPresetId;
  selectedSizePreset?: ImageEditorSizePresetId;
  selectedFormat?: ImageEditorFormatId;
}) {
  await withDbTransaction(async (client) => {
    const asset = await getAssetRowForUpdate(options.assetId, client);

    if (!asset) {
      throw new Error('Image editor asset not found.');
    }

    if (Number(asset.current_revision) !== Number(options.expectedRevision)) {
      throw new Error('Image editor asset changed by another user. Please refresh and try again.');
    }

    const selectedDimensionPreset = assertPresetOrDefault(
      options.selectedDimensionPreset ?? asset.selected_dimension_preset,
      ALLOWED_DIMENSION_PRESETS,
      asset.selected_dimension_preset,
    );
    const selectedSizePreset = assertPresetOrDefault(
      options.selectedSizePreset ?? asset.selected_size_preset,
      ALLOWED_SIZE_PRESETS,
      asset.selected_size_preset,
    );
    const selectedFormat = assertPresetOrDefault(
      options.selectedFormat ?? asset.selected_format,
      ALLOWED_FORMATS,
      asset.selected_format,
    );

    await queryDbWithClient(
      client,
      `
        UPDATE crm_image_editor_assets
        SET
          selected_dimension_preset = $2,
          selected_size_preset = $3,
          selected_format = $4,
          current_revision = $5,
          updated_at = NOW()
        WHERE id = $1
      `,
      [
        asset.id,
        selectedDimensionPreset,
        selectedSizePreset,
        selectedFormat,
        Number(asset.current_revision) + 1,
      ],
    );
  });

  const updated = await getAssetRowForUpdate(options.assetId);
  if (!updated) {
    throw new Error('Failed to read updated image editor asset preferences.');
  }

  return {
    asset: await mapAssetToSummary(updated),
  };
}

export async function undoRedoEditorAsset(input: ImageEditorUndoRedoInput): Promise<ImageEditorActionResult> {
  await withDbTransaction(async (client) => {
    const asset = await getAssetRowForUpdate(input.assetId, client);

    if (!asset) {
      throw new Error('Image editor asset not found.');
    }

    if (Number(asset.current_revision) !== Number(input.expectedRevision)) {
      throw new Error('Image editor asset changed by another user. Please refresh and try again.');
    }

    const currentVersionIndex = Number(asset.current_version_index);
    const targetVersionIndex =
      input.direction === 'undo'
        ? Math.max(0, currentVersionIndex - 1)
        : Math.min(Number(asset.max_version_index), currentVersionIndex + 1);

    if (targetVersionIndex === currentVersionIndex) {
      if (input.direction === 'undo') {
        throw new Error('Undo is not available for this image version.');
      }

      throw new Error('Redo is not available for this image version.');
    }

    await queryDbWithClient(
      client,
      `
        UPDATE crm_image_editor_assets
        SET
          current_version_index = $2,
          current_revision = $3,
          updated_at = NOW()
        WHERE id = $1
      `,
      [asset.id, targetVersionIndex, Number(asset.current_revision) + 1],
    );
  });

  const refreshed = await getAssetRowForUpdate(input.assetId);
  if (!refreshed) {
    throw new Error('Unable to read image editor asset after undo/redo.');
  }

  return {
    asset: await mapAssetToSummary(refreshed),
  };
}

export async function deleteImageEditorAsset(options: {
  assetId: string;
  expectedRevision?: number;
}) {
  return withDbTransaction(async (client) => {
    const asset = await getAssetRowForUpdate(options.assetId, client);
    if (!asset) {
      throw new Error('Image editor asset not found.');
    }

    if (
      typeof options.expectedRevision === 'number'
      && Number.isFinite(options.expectedRevision)
      && Number(asset.current_revision) !== Math.floor(options.expectedRevision)
    ) {
      throw new Error('Image editor asset changed by another user. Please refresh and try again.');
    }

    await queryDbWithClient(
      client,
      `
        DELETE FROM crm_image_editor_assets
        WHERE id = $1
      `,
      [asset.id],
    );

    return {
      assetId: asset.id,
      sourceMessageId: asset.source_message_id,
    };
  });
}

export async function getImageEditorAssetById(assetId: string) {
  const row = await getAssetRowForUpdate(assetId);
  if (!row) {
    return null;
  }

  return mapAssetToSummary(row);
}

export async function getImageEditorAssetLatestBinary(assetId: string) {
  const assetResult = await queryDb<EditorAssetRow>(
    `
      SELECT
        a.id,
        a.conversation_id,
        a.source_message_id,
        a.source_phone_e164,
        a.source_url,
        a.current_version_index,
        a.max_version_index,
        a.current_revision,
        a.selected_dimension_preset,
        a.selected_size_preset,
        a.selected_format,
        a.created_at::text,
        a.updated_at::text
      FROM crm_image_editor_assets a
      WHERE a.id = $1
      LIMIT 1
    `,
    [assetId],
  );

  const asset = assetResult.rows[0];
  if (!asset) {
    return null;
  }

  const versionResult = await queryDb<EditorVersionRow>(
    `
      SELECT
        v.id,
        v.asset_id,
        v.version_index,
        v.s3_bucket,
        v.s3_key,
        v.mime_type,
        v.width_px,
        v.height_px,
        v.byte_size,
        v.action_type,
        v.action_payload,
        v.created_at::text
      FROM crm_image_editor_versions v
      WHERE v.asset_id = $1
        AND v.version_index = $2
      LIMIT 1
    `,
    [asset.id, asset.current_version_index],
  );

  const version = versionResult.rows[0];
  if (!version) {
    return null;
  }

  if (getS3MissingConfig().length > 0) {
    throw new Error(
      'Image editor storage is not configured. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, AWS_BUCKET_NAME.',
    );
  }

  if (version.s3_bucket !== getS3Config().bucket) {
    throw new Error('Image editor version bucket mismatch.');
  }

  const url = await resolveEditorVersionUrls({
    bucket: version.s3_bucket,
    key: version.s3_key,
    mimeType: version.mime_type,
    fileName: editorFileName({
      assetId: version.asset_id,
      versionIndex: version.version_index,
      mimeType: version.mime_type,
    }),
  });

  const binaryResponse = await fetch(url.viewUrl, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!binaryResponse.ok) {
    throw new Error('Failed to fetch image editor binary from storage.');
  }

  const buffer = Buffer.from(await binaryResponse.arrayBuffer());
  return {
    asset: await mapAssetToSummary(asset),
    buffer,
    mimeType: version.mime_type,
    widthPx: version.width_px,
    heightPx: version.height_px,
  };
}

