import { randomUUID } from 'crypto';

import { normalizeToE164 } from '@/lib/whatsapp/phone';
import { queryDb } from '@/lib/whatsapp/db';
import { getPresignedMediaUrl } from '@/lib/whatsapp/s3';

import type { DatabaseRecord } from '@/lib/crm/database-types';

interface WhatsAppDatabaseRow {
  phone: string;
  name: string;
  avatarUrl: string | null;
  joinedDate: string;
  inboundImageCount: number;
  profileStatus: string | null;
  paymentStatus: string | null;
  appliedStatus: string | null;
}

interface WhatsAppDatabaseImageRow {
  id: string;
  timestamp: string;
  s3Key: string | null;
  fileName: string | null;
  mimeType: string | null;
  metadata?: Record<string, unknown>;
}

const FALLBACK_VALUE = '-';
const DEFAULT_PROFILE_STATUS: DatabaseRecord['profileStatus'] = 'Progress';
const DEFAULT_PAYMENT_STATUS: DatabaseRecord['paymentStatus'] = 'No';

const PROFILE_CONTROL_OPTIONS = ['Progress', 'Ready'] as const;
const YES_NO_OPTIONS = ['Yes', 'No'] as const;
const INFORMATION_TEMPLATE_GLOBAL_SCOPE = 'global';
const INFORMATION_TEMPLATE_SEED = [
  { slug: 'nepal-police', name: 'Nepal-police' },
  { slug: 'nepal-army', name: 'Nepal-Army' },
  { slug: 'sasastra-police', name: 'Sasastra-Police' },
  { slug: 'kharidar', name: 'Kharidar' },
  { slug: 'nayab-suba', name: 'Nayab-Suba' },
  { slug: 'airport', name: 'Airport' },
  { slug: 'teaching', name: 'Teaching' },
  { slug: 'loksewa', name: 'Loksewa' },
  { slug: 'bankinformation', name: 'Bankinformation' },
] as const;

export type ProfileControlStatus = (typeof PROFILE_CONTROL_OPTIONS)[number];
export type YesNoControlStatus = (typeof YES_NO_OPTIONS)[number];

export interface DatabaseHeaderStatuses {
  profileStatus: ProfileControlStatus;
  paymentStatus: YesNoControlStatus;
  appliedStatus: YesNoControlStatus;
}

interface DatabaseInformationTemplateRow {
  id: string;
  phoneE164: string;
  slug: string;
  name: string;
  prompt: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface DatabaseInformationNoteRow {
  phoneE164: string;
  templateId: string;
  content: string;
  updatedAt: string;
}

export interface DatabaseInformationTemplate {
  id: string;
  phoneE164: string;
  slug: string;
  name: string;
  prompt: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseInformationNote {
  phoneE164: string;
  templateId: string;
  content: string;
  updatedAt: string;
}

function normalizeProfileControlStatus(value: unknown): ProfileControlStatus {
  if (typeof value === 'string' && value.trim().toLowerCase() === 'ready') {
    return 'Ready';
  }

  return 'Progress';
}

function normalizeYesNoControlStatus(value: unknown): YesNoControlStatus {
  if (typeof value === 'string' && value.trim().toLowerCase() === 'yes') {
    return 'Yes';
  }

  return 'No';
}

function mapControlToRecordProfileStatus(status: ProfileControlStatus): DatabaseRecord['profileStatus'] {
  return status === 'Ready' ? 'Ready' : 'Progress';
}

function mapControlToRecordPaymentStatus(status: YesNoControlStatus): DatabaseRecord['paymentStatus'] {
  return status;
}

function mapControlToRecordAppliedStatus(status: YesNoControlStatus): DatabaseRecord['applied'] {
  return status;
}

function normalizeActorUserId(value?: string | null) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildInformationTemplateId(slug: string) {
  return `${INFORMATION_TEMPLATE_GLOBAL_SCOPE}:${slug}`;
}

function extractInformationTemplateSlug(templateId: string) {
  const segments = templateId.split(':');
  if (segments.length < 2) {
    return null;
  }

  const slug = segments[1]?.trim();
  return slug ? slug : null;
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

function inferMediaUrlFromMetadata(metadata: unknown, mode: 'view' | 'download') {
  const obj = asObject(metadata);
  if (!obj) {
    return undefined;
  }

  const directCandidates =
    mode === 'download'
      ? [obj.mediaDownloadUrl, obj.downloadUrl, obj.fileUrl]
      : [obj.mediaViewUrl, obj.mediaUrl, obj.url, obj.imageUrl];

  const nestedMedia = asObject(obj.media);
  const nestedCandidates = nestedMedia
    ? mode === 'download'
      ? [nestedMedia.downloadUrl, nestedMedia.url]
      : [nestedMedia.viewUrl, nestedMedia.url]
    : [];

  return firstString([...directCandidates, ...nestedCandidates]);
}

function formatJoinedDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return FALLBACK_VALUE;
  }

  return date.toLocaleDateString();
}

function toDatabaseRecord(row: WhatsAppDatabaseRow, index: number): DatabaseRecord {
  const profileControl = normalizeProfileControlStatus(row.profileStatus);
  const paymentControl = normalizeYesNoControlStatus(row.paymentStatus);
  const appliedControl = normalizeYesNoControlStatus(row.appliedStatus);

  return {
    id: row.phone,
    serialNumber: index + 1,
    name: row.name,
    email: FALLBACK_VALUE,
    address: FALLBACK_VALUE,
    contact: row.phone,
    service: FALLBACK_VALUE,
    profileStatus: mapControlToRecordProfileStatus(profileControl),
    paymentStatus: mapControlToRecordPaymentStatus(paymentControl),
    applied: mapControlToRecordAppliedStatus(appliedControl),
    joinedDate: formatJoinedDate(row.joinedDate),
    avatarUrl: row.avatarUrl ?? undefined,
    clientImageCount: Number(row.inboundImageCount ?? 0),
  };
}

function pickImageUrl(row: WhatsAppDatabaseImageRow) {
  return (
    inferMediaUrlFromMetadata(row.metadata, 'view')
    || inferMediaUrlFromMetadata(row.metadata, 'download')
  );
}

async function resolveImageUrl(row: WhatsAppDatabaseImageRow) {
  if (row.s3Key) {
    try {
      const signed = await getPresignedMediaUrl(row.s3Key, {
        fileName: row.fileName ?? undefined,
        contentType: row.mimeType ?? undefined,
      });

      if (signed) {
        return signed;
      }
    } catch {
      // ignore and fallback to metadata URL
    }
  }

  return pickImageUrl(row);
}

export interface WhatsAppDatabaseDetail {
  phone: string;
  name: string;
  email: string;
  address: string;
  service: string;
  profile: string;
  payment: string;
  applied: string;
  avatarUrl?: string;
  images: string[];
}

interface WhatsAppDatabaseStatusRow {
  profileStatus: string;
  paymentStatus: string;
  appliedStatus: string;
}

export interface UpdateDatabaseHeaderStatusesInput {
  profileStatus?: ProfileControlStatus;
  paymentStatus?: YesNoControlStatus;
  appliedStatus?: YesNoControlStatus;
  updatedByUserId?: string | null;
}

export async function getDatabaseHeaderStatuses(phoneE164: string): Promise<DatabaseHeaderStatuses> {
  const normalized = normalizeToE164(phoneE164);

  const result = await queryDb<WhatsAppDatabaseStatusRow>(
    `
      SELECT
        profile_status AS "profileStatus",
        payment_status AS "paymentStatus",
        applied_status AS "appliedStatus"
      FROM crm_whatsapp_client_statuses
      WHERE phone_e164 = $1
      LIMIT 1
    `,
    [normalized],
  );

  const row = result.rows[0];
  if (!row) {
    return {
      profileStatus: 'Progress',
      paymentStatus: 'No',
      appliedStatus: 'No',
    };
  }

  return {
    profileStatus: normalizeProfileControlStatus(row.profileStatus),
    paymentStatus: normalizeYesNoControlStatus(row.paymentStatus),
    appliedStatus: normalizeYesNoControlStatus(row.appliedStatus),
  };
}

export async function upsertDatabaseHeaderStatuses(
  phoneE164: string,
  input: UpdateDatabaseHeaderStatusesInput,
): Promise<DatabaseHeaderStatuses> {
  const normalized = normalizeToE164(phoneE164);

  const existing = await getDatabaseHeaderStatuses(normalized);
  const next = {
    profileStatus: input.profileStatus ?? existing.profileStatus,
    paymentStatus: input.paymentStatus ?? existing.paymentStatus,
    appliedStatus: input.appliedStatus ?? existing.appliedStatus,
  };

  const updatedByUserId =
    typeof input.updatedByUserId === 'string' && input.updatedByUserId.trim().length > 0
      ? input.updatedByUserId.trim()
      : null;

  await queryDb(
    `
      INSERT INTO crm_whatsapp_client_statuses (
        phone_e164,
        profile_status,
        payment_status,
        applied_status,
        updated_by_user_id,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (phone_e164) DO UPDATE
      SET
        profile_status = EXCLUDED.profile_status,
        payment_status = EXCLUDED.payment_status,
        applied_status = EXCLUDED.applied_status,
        updated_by_user_id = EXCLUDED.updated_by_user_id,
        updated_at = NOW()
    `,
    [
      normalized,
      next.profileStatus,
      next.paymentStatus,
      next.appliedStatus,
      updatedByUserId,
    ],
  );

  return next;
}

async function ensureDefaultInformationTemplates(actorUserId?: string | null) {
  const valuesSql: string[] = [];
  const params: unknown[] = [];
  const normalizedActor = normalizeActorUserId(actorUserId);

  for (const [index, template] of INFORMATION_TEMPLATE_SEED.entries()) {
    const paramIndex = index * 8;
    valuesSql.push(
      `($${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4}, $${paramIndex + 5}, $${paramIndex + 6}, $${paramIndex + 7}, $${paramIndex + 8}, NOW(), NOW())`,
    );

    params.push(
      buildInformationTemplateId(template.slug),
      INFORMATION_TEMPLATE_GLOBAL_SCOPE,
      template.slug,
      template.name,
      '',
      index,
      normalizedActor,
      normalizedActor,
    );
  }

  await queryDb(
    `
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
      VALUES ${valuesSql.join(', ')}
      ON CONFLICT (phone_e164, slug) DO NOTHING
    `,
    params,
  );
}

export async function getOrCreateDatabaseInformationTemplates(
  phoneE164: string,
  actorUserId?: string | null,
): Promise<DatabaseInformationTemplate[]> {
  const normalized = normalizeToE164(phoneE164);
  await ensureDefaultInformationTemplates(actorUserId);

  const result = await queryDb<DatabaseInformationTemplateRow>(
    `
      SELECT
        id,
        phone_e164 AS "phoneE164",
        slug,
        name,
        prompt,
        sort_order AS "sortOrder",
        created_at::text AS "createdAt",
        updated_at::text AS "updatedAt"
      FROM crm_information_templates
      WHERE phone_e164 = $1
      ORDER BY sort_order ASC, created_at ASC
    `,
    [INFORMATION_TEMPLATE_GLOBAL_SCOPE],
  );

  return result.rows.map((row) => ({
    id: row.id,
    phoneE164: normalized,
    slug: row.slug,
    name: row.name,
    prompt: row.prompt,
    sortOrder: Number(row.sortOrder ?? 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export interface UpdateDatabaseInformationTemplateInput {
  templateId: string;
  name: string;
  prompt: string;
  updatedByUserId?: string | null;
}

export interface CreateDatabaseInformationTemplateInput {
  name: string;
  prompt: string;
  updatedByUserId?: string | null;
}

export async function updateDatabaseInformationTemplateById(
  _phoneE164: string,
  input: UpdateDatabaseInformationTemplateInput,
): Promise<DatabaseInformationTemplate | null> {
  await ensureDefaultInformationTemplates(input.updatedByUserId ?? null);

  const templateId = input.templateId.trim();
  const name = input.name.trim();

  if (!templateId || !name) {
    return null;
  }

  const prompt = input.prompt;
  const updatedByUserId = normalizeActorUserId(input.updatedByUserId);

  const result = await queryDb<DatabaseInformationTemplateRow>(
    `
      UPDATE crm_information_templates
      SET
        name = $3,
        prompt = $4,
        updated_by_user_id = $5,
        updated_at = NOW()
      WHERE phone_e164 = $1 AND id = $2
      RETURNING
        id,
        phone_e164 AS "phoneE164",
        slug,
        name,
        prompt,
        sort_order AS "sortOrder",
        created_at::text AS "createdAt",
        updated_at::text AS "updatedAt"
    `,
    [INFORMATION_TEMPLATE_GLOBAL_SCOPE, templateId, name, prompt, updatedByUserId],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    phoneE164: INFORMATION_TEMPLATE_GLOBAL_SCOPE,
    slug: row.slug,
    name: row.name,
    prompt: row.prompt,
    sortOrder: Number(row.sortOrder ?? 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function createDatabaseInformationTemplate(
  _phoneE164: string,
  input: CreateDatabaseInformationTemplateInput,
): Promise<DatabaseInformationTemplate | null> {
  await ensureDefaultInformationTemplates(input.updatedByUserId ?? null);

  const name = input.name.trim();
  if (!name) {
    return null;
  }

  const prompt = input.prompt;
  const slugBase = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'template';
  const slug = `${slugBase}-${Date.now().toString(36)}`;
  const updatedByUserId = normalizeActorUserId(input.updatedByUserId);

  const maxSortResult = await queryDb<{ maxSortOrder: number | null }>(
    `
      SELECT COALESCE(MAX(sort_order), -1)::int AS "maxSortOrder"
      FROM crm_information_templates
      WHERE phone_e164 = $1
    `,
    [INFORMATION_TEMPLATE_GLOBAL_SCOPE],
  );
  const nextSortOrder = Number(maxSortResult.rows[0]?.maxSortOrder ?? -1) + 1;

  const templateId = `${INFORMATION_TEMPLATE_GLOBAL_SCOPE}:${slug}:${randomUUID()}`;
  const result = await queryDb<DatabaseInformationTemplateRow>(
    `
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
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
      RETURNING
        id,
        phone_e164 AS "phoneE164",
        slug,
        name,
        prompt,
        sort_order AS "sortOrder",
        created_at::text AS "createdAt",
        updated_at::text AS "updatedAt"
    `,
    [
      templateId,
      INFORMATION_TEMPLATE_GLOBAL_SCOPE,
      slug,
      name,
      prompt,
      nextSortOrder,
      updatedByUserId,
      updatedByUserId,
    ],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    phoneE164: INFORMATION_TEMPLATE_GLOBAL_SCOPE,
    slug: row.slug,
    name: row.name,
    prompt: row.prompt,
    sortOrder: Number(row.sortOrder ?? 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function deleteDatabaseInformationTemplateById(
  _phoneE164: string,
  templateId: string,
): Promise<boolean> {
  await ensureDefaultInformationTemplates(null);

  const trimmedTemplateId = templateId.trim();
  if (!trimmedTemplateId) {
    return false;
  }

  const seedIds = INFORMATION_TEMPLATE_SEED.map((item) => buildInformationTemplateId(item.slug));
  if (seedIds.includes(trimmedTemplateId)) {
    return false;
  }

  const result = await queryDb<{ id: string }>(
    `
      DELETE FROM crm_information_templates
      WHERE phone_e164 = $1
        AND id = $2
      RETURNING id
    `,
    [INFORMATION_TEMPLATE_GLOBAL_SCOPE, trimmedTemplateId],
  );

  if (result.rows.length === 0) {
    return false;
  }

  await queryDb(
    `
      DELETE FROM crm_information_notes
      WHERE template_id = $1
    `,
    [trimmedTemplateId],
  );

  return true;
}

export interface UpsertDatabaseInformationNoteInput {
  templateId?: string;
  content: string;
  updatedByUserId?: string | null;
}

export async function getDatabaseInformationNote(
  phoneE164: string,
  templateId = 'general',
): Promise<DatabaseInformationNote> {
  const normalized = normalizeToE164(phoneE164);
  const normalizedTemplateId = templateId.trim() || 'general';
  const templateSlug = extractInformationTemplateSlug(normalizedTemplateId);
  const legacyTemplateId =
    normalizedTemplateId.startsWith(`${INFORMATION_TEMPLATE_GLOBAL_SCOPE}:`) && templateSlug
      ? `${normalized}:${templateSlug}`
      : null;
  const legacyTemplateIdPrefix = legacyTemplateId ? `${legacyTemplateId}:%` : null;
  const candidateTemplateIds =
    legacyTemplateId && legacyTemplateId !== normalizedTemplateId
      ? [normalizedTemplateId, legacyTemplateId]
      : [normalizedTemplateId];

  const result = await queryDb<DatabaseInformationNoteRow>(
    `
      SELECT
        phone_e164 AS "phoneE164",
        template_id AS "templateId",
        content,
        updated_at::text AS "updatedAt"
      FROM crm_information_notes
      WHERE phone_e164 = $1
        AND (
          template_id = ANY($2::text[])
          OR ($4::text IS NOT NULL AND template_id LIKE $4)
        )
      ORDER BY CASE WHEN template_id = $3 THEN 0 ELSE 1 END, updated_at DESC
      LIMIT 1
    `,
    [normalized, candidateTemplateIds, normalizedTemplateId, legacyTemplateIdPrefix],
  );

  const row = result.rows[0];
  if (!row) {
    return {
      phoneE164: normalized,
      templateId: normalizedTemplateId,
      content: '',
      updatedAt: new Date(0).toISOString(),
    };
  }

  if (row.templateId !== normalizedTemplateId) {
    const migrated = await queryDb<DatabaseInformationNoteRow>(
      `
        INSERT INTO crm_information_notes (
          phone_e164,
          template_id,
          content,
          updated_by_user_id,
          created_at,
          updated_at
        )
        VALUES ($1, $2, $3, NULL, NOW(), NOW())
        ON CONFLICT (phone_e164, template_id) DO UPDATE
        SET
          content = EXCLUDED.content,
          updated_by_user_id = EXCLUDED.updated_by_user_id,
          updated_at = NOW()
        RETURNING
          phone_e164 AS "phoneE164",
          template_id AS "templateId",
          content,
          updated_at::text AS "updatedAt"
      `,
      [normalized, normalizedTemplateId, row.content],
    );

    await queryDb(
      `
        DELETE FROM crm_information_notes
        WHERE phone_e164 = $1
          AND template_id = $2
      `,
      [normalized, row.templateId],
    );

    const migratedRow = migrated.rows[0];
    return {
      phoneE164: migratedRow.phoneE164,
      templateId: migratedRow.templateId,
      content: migratedRow.content,
      updatedAt: migratedRow.updatedAt,
    };
  }

  return {
    phoneE164: row.phoneE164,
    templateId: row.templateId,
    content: row.content,
    updatedAt: row.updatedAt,
  };
}

export async function upsertDatabaseInformationNote(
  phoneE164: string,
  input: UpsertDatabaseInformationNoteInput,
): Promise<DatabaseInformationNote> {
  const normalized = normalizeToE164(phoneE164);
  const normalizedTemplateId = typeof input.templateId === 'string' && input.templateId.trim()
    ? input.templateId.trim()
    : 'general';
  const content = typeof input.content === 'string' ? input.content : '';
  const updatedByUserId = normalizeActorUserId(input.updatedByUserId);

  const result = await queryDb<DatabaseInformationNoteRow>(
    `
      INSERT INTO crm_information_notes (
        phone_e164,
        template_id,
        content,
        updated_by_user_id,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, NOW(), NOW())
      ON CONFLICT (phone_e164, template_id) DO UPDATE
      SET
        content = EXCLUDED.content,
        updated_by_user_id = EXCLUDED.updated_by_user_id,
        updated_at = NOW()
      RETURNING
        phone_e164 AS "phoneE164",
        template_id AS "templateId",
        content,
        updated_at::text AS "updatedAt"
    `,
    [normalized, normalizedTemplateId, content, updatedByUserId],
  );

  const row = result.rows[0];
  return {
    phoneE164: row.phoneE164,
    templateId: row.templateId,
    content: row.content,
    updatedAt: row.updatedAt,
  };
}

export async function listWhatsAppDatabaseRecords(): Promise<DatabaseRecord[]> {
  const result = await queryDb<WhatsAppDatabaseRow>(
    `
      SELECT
        c.phone_e164 AS phone,
        ct.display_name AS name,
        ct.profile_photo_url AS "avatarUrl",
        c.last_message_at::text AS "joinedDate",
        s.profile_status AS "profileStatus",
        s.payment_status AS "paymentStatus",
        s.applied_status AS "appliedStatus",
        (
          SELECT COUNT(*)
          FROM whatsapp_messages m
          WHERE m.conversation_id = c.id
            AND m.direction = 'inbound'
            AND m.type = 'image'
        )::int AS "inboundImageCount"
      FROM whatsapp_conversations c
      JOIN whatsapp_contacts ct ON ct.id = c.contact_id
      LEFT JOIN crm_whatsapp_client_statuses s ON s.phone_e164 = c.phone_e164
      WHERE EXISTS (
        SELECT 1
        FROM whatsapp_messages any_message
        WHERE any_message.conversation_id = c.id
      )
      ORDER BY c.last_message_at DESC
    `,
  );

  return result.rows.map((row, index) => toDatabaseRecord(row, index));
}

export async function getWhatsAppDatabaseDetailByPhone(phoneId: string): Promise<WhatsAppDatabaseDetail | null> {
  let phone = '';
  try {
    phone = normalizeToE164(decodeURIComponent(phoneId));
  } catch {
    return null;
  }

  const headerResult = await queryDb<WhatsAppDatabaseRow>(
    `
      SELECT
        c.phone_e164 AS phone,
        ct.display_name AS name,
        ct.profile_photo_url AS "avatarUrl",
        c.last_message_at::text AS "joinedDate",
        s.profile_status AS "profileStatus",
        s.payment_status AS "paymentStatus",
        s.applied_status AS "appliedStatus",
        0::int AS "inboundImageCount"
      FROM whatsapp_conversations c
      JOIN whatsapp_contacts ct ON ct.id = c.contact_id
      LEFT JOIN crm_whatsapp_client_statuses s ON s.phone_e164 = c.phone_e164
      WHERE c.phone_e164 = $1
      LIMIT 1
    `,
    [phone],
  );

  const row = headerResult.rows[0];
  if (!row) {
    return null;
  }

  const imagesResult = await queryDb<WhatsAppDatabaseImageRow>(
    `
      SELECT
        m.id,
        m.timestamp::text AS timestamp,
        mo.s3_key AS "s3Key",
        m.file_name AS "fileName",
        m.mime_type AS "mimeType",
        m.metadata
      FROM whatsapp_messages m
      LEFT JOIN whatsapp_media_objects mo ON mo.message_id = m.id
      WHERE m.phone_e164 = $1
        AND m.direction = 'inbound'
        AND m.type = 'image'
      ORDER BY m.timestamp DESC
    `,
    [phone],
  );

  const resolvedImages = await Promise.all(imagesResult.rows.map((imageRow) => resolveImageUrl(imageRow)));
  const images = resolvedImages.filter((value): value is string => Boolean(value));

  return {
    phone: row.phone,
    name: row.name,
    email: FALLBACK_VALUE,
    address: FALLBACK_VALUE,
    service: FALLBACK_VALUE,
    profile: normalizeProfileControlStatus(row.profileStatus).toLowerCase(),
    payment: normalizeYesNoControlStatus(row.paymentStatus),
    applied: normalizeYesNoControlStatus(row.appliedStatus),
    avatarUrl: row.avatarUrl ?? undefined,
    images,
  };
}

