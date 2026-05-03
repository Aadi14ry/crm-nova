import { randomUUID } from 'node:crypto';
import type { QueryResultRow } from 'pg';

import { safeJsonValue } from '@/lib/whatsapp/media-types';
import { queryDb } from '@/lib/whatsapp/db';

import type {
  AiAppendMessageInput,
  AiAttachmentInput,
  AiChatAttachment,
  AiChatConversationSummary,
  AiChatMessage,
  AiCreateConversationInput,
  AiUpdateConversationInput,
} from './types';

declare global {
  // eslint-disable-next-line no-var
  var __novaAxisAiChatSchemaReady: Promise<void> | undefined;
}

const AI_CHAT_SCHEMA_SQL = `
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

DROP INDEX IF EXISTS idx_ai_chat_conversations_owner_last_message;

ALTER TABLE ai_chat_conversations
  DROP COLUMN IF EXISTS owner_user_id;

CREATE INDEX IF NOT EXISTS idx_ai_chat_conversations_workspace_last_message
  ON ai_chat_conversations (workspace_key, last_message_at DESC)
  WHERE deleted_at IS NULL;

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

CREATE TABLE IF NOT EXISTS ai_chat_attachments (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_chat_conversations(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL REFERENCES ai_chat_messages(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  extracted_text TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_attachments_conversation_created
  ON ai_chat_attachments (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_attachments_message_created
  ON ai_chat_attachments (message_id, created_at ASC);
`;

async function ensureAiChatSchema() {
  if (!globalThis.__novaAxisAiChatSchemaReady) {
    globalThis.__novaAxisAiChatSchemaReady = (async () => {
      await queryDb(AI_CHAT_SCHEMA_SQL);
    })();
  }

  return globalThis.__novaAxisAiChatSchemaReady;
}

async function aiQueryDb<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) {
  await ensureAiChatSchema();

  try {
    return await queryDb<T>(text, params);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const missingAiRelation = /relation\s+"ai_chat_(conversations|messages)"\s+does\s+not\s+exist/i.test(message);

    if (!missingAiRelation) {
      throw error;
    }

    globalThis.__novaAxisAiChatSchemaReady = undefined;
    await ensureAiChatSchema();
    return queryDb<T>(text, params);
  }
}

interface AiConversationRow {
  id: string;
  workspace_key: string;
  title: string;
  last_message_preview: string;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

interface AiMessageRow {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider: string;
  model: string | null;
  token_usage: unknown;
  latency_ms: number | null;
  error: string | null;
  metadata: unknown;
  created_at: string;
}

interface AiAttachmentRow {
  id: string;
  conversation_id: string;
  message_id: string;
  role: 'user' | 'assistant';
  file_name: string;
  mime_type: string;
  file_size_bytes: string;
  extracted_text: string | null;
  metadata: unknown;
  created_at: string;
}

function toConversationSummary(row: AiConversationRow, messageCount: number): AiChatConversationSummary {
  return {
    id: row.id,
    workspaceKey: row.workspace_key,
    title: row.title,
    lastMessagePreview: row.last_message_preview,
    lastMessageAt: new Date(row.last_message_at).toISOString(),
    messageCount,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function toAttachment(row: AiAttachmentRow): AiChatAttachment {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    messageId: row.message_id,
    role: row.role,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes ?? '0'),
    extractedText: row.extracted_text,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toMessage(row: AiMessageRow, attachments: AiChatAttachment[] = []): AiChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    model: row.model,
    provider: row.provider,
    tokenUsage: (row.token_usage as Record<string, unknown>) ?? {},
    latencyMs: row.latency_ms,
    error: row.error,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    attachments,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

async function listAiAttachmentsForMessageIds(messageIds: string[]) {
  if (messageIds.length === 0) {
    return new Map<string, AiChatAttachment[]>();
  }

  const result = await aiQueryDb<AiAttachmentRow>(
    `
      SELECT
        id,
        conversation_id,
        message_id,
        role,
        file_name,
        mime_type,
        file_size_bytes::text,
        extracted_text,
        metadata,
        created_at
      FROM ai_chat_attachments
      WHERE message_id = ANY($1::text[])
      ORDER BY created_at ASC
    `,
    [messageIds],
  );

  const grouped = new Map<string, AiChatAttachment[]>();
  for (const row of result.rows) {
    const attachment = toAttachment(row);
    const list = grouped.get(attachment.messageId) ?? [];
    list.push(attachment);
    grouped.set(attachment.messageId, list);
  }

  return grouped;
}

async function getConversationMessageCount(conversationId: string) {
  const countResult = await aiQueryDb<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM ai_chat_messages
      WHERE conversation_id = $1
    `,
    [conversationId],
  );

  return Number(countResult.rows[0]?.count ?? '0');
}

export async function createAiConversation(input: AiCreateConversationInput = {}) {
  const id = randomUUID();
  const title = input.title?.trim() || 'New chat';
  const workspaceKey = input.workspaceKey?.trim() || 'shared';

  const result = await aiQueryDb<AiConversationRow>(
    `
      INSERT INTO ai_chat_conversations (
        id,
        workspace_key,
        title,
        last_message_preview,
        last_message_at,
        metadata,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, 'No messages yet', NOW(), $4::jsonb, NOW(), NOW())
      RETURNING
        id,
        workspace_key,
        title,
        last_message_preview,
        last_message_at,
        created_at,
        updated_at
    `,
    [
      id,
      workspaceKey,
      title,
      JSON.stringify(safeJsonValue(input.metadata ?? {})),
    ],
  );

  return toConversationSummary(result.rows[0], 0);
}

export async function listAiConversations(options?: {
  workspaceKey?: string;
  limit?: number;
}) {
  const workspaceKey = options?.workspaceKey?.trim() || 'shared';
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 300);

  const result = await aiQueryDb<AiConversationRow & { message_count: string }>(
    `
      SELECT
        c.id,
        c.workspace_key,
        c.title,
        c.last_message_preview,
        c.last_message_at,
        c.created_at,
        c.updated_at,
        COUNT(m.id)::text AS message_count
      FROM ai_chat_conversations c
      LEFT JOIN ai_chat_messages m ON m.conversation_id = c.id
      WHERE c.workspace_key = $1
        AND c.deleted_at IS NULL
      GROUP BY
        c.id,
        c.workspace_key,
        c.title,
        c.last_message_preview,
        c.last_message_at,
        c.created_at,
        c.updated_at
      ORDER BY c.last_message_at DESC
      LIMIT $2
    `,
    [workspaceKey, limit],
  );

  return result.rows.map((row) => toConversationSummary(row, Number(row.message_count ?? '0')));
}

export async function getAiConversationById(conversationId: string) {

  const result = await aiQueryDb<AiConversationRow>(
    `
      SELECT
        id,
        workspace_key,
        title,
        last_message_preview,
        last_message_at,
        created_at,
        updated_at
      FROM ai_chat_conversations
      WHERE id = $1
        AND deleted_at IS NULL
      LIMIT 1
    `,
    [conversationId],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const messageCount = await getConversationMessageCount(conversationId);
  return toConversationSummary(row, messageCount);
}

export async function updateAiConversation(conversationId: string, input: AiUpdateConversationInput) {
  const result = await aiQueryDb<AiConversationRow>(
    `
      UPDATE ai_chat_conversations
      SET
        title = COALESCE($2, title),
        archived_at = COALESCE($3, archived_at),
        deleted_at = COALESCE($4, deleted_at),
        metadata = CASE
          WHEN $5::jsonb IS NULL THEN metadata
          ELSE metadata || $5::jsonb
        END,
        updated_at = NOW()
      WHERE id = $1
      RETURNING
        id,
        workspace_key,
        title,
        last_message_preview,
        last_message_at,
        created_at,
        updated_at
    `,
    [
      conversationId,
      input.title ?? null,
      input.archivedAt ?? null,
      input.deletedAt ?? null,
      input.metadata ? JSON.stringify(safeJsonValue(input.metadata)) : null,
    ],
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const messageCount = await getConversationMessageCount(conversationId);
  return toConversationSummary(row, messageCount);
}

export async function appendAiMessage(input: AiAppendMessageInput) {
  const messageId = randomUUID();
  const content = input.content.trim();

  if (!content) {
    throw new Error('Message content cannot be empty.');
  }

  const conversation = await getAiConversationById(input.conversationId);

  if (!conversation) {
    throw new Error('Conversation not found.');
  }

  const messageInsert = await aiQueryDb<AiMessageRow>(
    `
      INSERT INTO ai_chat_messages (
        id,
        conversation_id,
        role,
        content,
        provider,
        model,
        token_usage,
        latency_ms,
        error,
        metadata,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb, NOW())
      RETURNING
        id,
        conversation_id,
        role,
        content,
        provider,
        model,
        token_usage,
        latency_ms,
        error,
        metadata,
        created_at
    `,
    [
      messageId,
      input.conversationId,
      input.role,
      content,
      input.provider ?? 'gemini',
      input.model ?? null,
      JSON.stringify(safeJsonValue(input.tokenUsage ?? {})),
      input.latencyMs ?? null,
      input.error ?? null,
      JSON.stringify(safeJsonValue(input.metadata ?? {})),
    ],
  );

  await aiQueryDb(
    `
      UPDATE ai_chat_conversations
      SET
        last_message_preview = $2,
        last_message_at = NOW(),
        updated_at = NOW()
      WHERE id = $1
    `,
    [
      input.conversationId,
      content.length > 180 ? `${content.slice(0, 177)}...` : content,
    ],
  );

  return toMessage(messageInsert.rows[0], []);
}

export async function listAiMessages(
  conversationId: string,
  limit = 200,
) {
  const normalizedLimit = Math.min(Math.max(limit, 1), 500);

  const result = await aiQueryDb<AiMessageRow>(
    `
      SELECT
        m.id,
        m.conversation_id,
        m.role,
        m.content,
        m.provider,
        m.model,
        m.token_usage,
        m.latency_ms,
        m.error,
        m.metadata,
        m.created_at
      FROM ai_chat_messages m
      INNER JOIN ai_chat_conversations c ON c.id = m.conversation_id
      WHERE m.conversation_id = $1
        AND c.deleted_at IS NULL
      ORDER BY m.created_at ASC
      LIMIT $2
    `,
    [conversationId, normalizedLimit],
  );

  const attachmentsMap = await listAiAttachmentsForMessageIds(result.rows.map((row) => row.id));

  return result.rows.map((row) => toMessage(row, attachmentsMap.get(row.id) ?? []));
}

export async function appendAiAttachments(input: {
  conversationId: string;
  messageId: string;
  role: 'user' | 'assistant';
  attachments: AiAttachmentInput[];
}) {
  const filtered = input.attachments
    .map((item) => ({
      fileName: item.fileName?.trim() || 'attachment',
      mimeType: item.mimeType?.trim() || 'application/octet-stream',
      fileSizeBytes: Math.max(0, Math.floor(item.fileSizeBytes ?? 0)),
      extractedText:
        typeof item.extractedText === 'string' && item.extractedText.trim().length > 0
          ? item.extractedText.trim()
          : null,
      metadata: safeJsonValue(item.metadata ?? {}) as Record<string, unknown>,
    }))
    .filter((item) => item.fileSizeBytes > 0);

  if (filtered.length === 0) {
    return [] as AiChatAttachment[];
  }

  const ownershipCheck = await aiQueryDb<{ exists: boolean }>(
    `
      SELECT EXISTS(
        SELECT 1
        FROM ai_chat_messages m
        INNER JOIN ai_chat_conversations c ON c.id = m.conversation_id
        WHERE m.id = $1
          AND m.conversation_id = $2
          AND c.deleted_at IS NULL
        ) AS exists
    `,
    [input.messageId, input.conversationId],
  );

  if (!ownershipCheck.rows[0]?.exists) {
    throw new Error('Message not found for attachment append.');
  }

  const inserted: AiChatAttachment[] = [];
  for (const attachment of filtered) {
    const result = await aiQueryDb<AiAttachmentRow>(
      `
        INSERT INTO ai_chat_attachments (
          id,
          conversation_id,
          message_id,
          role,
          file_name,
          mime_type,
          file_size_bytes,
          extracted_text,
          metadata,
          created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, NOW())
        RETURNING
          id,
          conversation_id,
          message_id,
          role,
          file_name,
          mime_type,
          file_size_bytes::text,
          extracted_text,
          metadata,
          created_at
      `,
      [
        randomUUID(),
        input.conversationId,
        input.messageId,
        input.role,
        attachment.fileName,
        attachment.mimeType,
        attachment.fileSizeBytes,
        attachment.extractedText,
        JSON.stringify(attachment.metadata),
      ],
    );

    inserted.push(toAttachment(result.rows[0]));
  }

  return inserted;
}

export async function maybeAutoTitleConversation(
  conversationId: string,
) {

  const conversation = await getAiConversationById(conversationId);
  if (!conversation) {
    return null;
  }

  const shouldAutoTitle = conversation.title === 'New chat' || conversation.title === 'Untitled chat';
  if (!shouldAutoTitle) {
    return conversation;
  }

  const messages = await listAiMessages(conversationId, 5);
  const firstUser = messages.find((msg) => msg.role === 'user');
  if (!firstUser) {
    return conversation;
  }

  const trimmed = firstUser.content.trim();
  const title = trimmed.length > 60 ? `${trimmed.slice(0, 57)}...` : trimmed;
  if (!title) {
    return conversation;
  }

  return updateAiConversation(conversationId, { title });
}

export async function softDeleteAiConversation(
  conversationId: string,
) {

  return updateAiConversation(conversationId, {
    deletedAt: new Date().toISOString(),
  });
}

