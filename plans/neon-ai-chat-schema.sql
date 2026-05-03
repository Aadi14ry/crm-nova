-- Neon PostgreSQL schema for NovaAxis Gemini AI chat persistence
-- Run this script in Neon SQL editor for manual table creation/update.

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
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT 'New chat';

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS last_message_preview TEXT NOT NULL DEFAULT 'No messages yet';

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE ai_chat_conversations
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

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

ALTER TABLE ai_chat_messages
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_conversation_created
  ON ai_chat_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_created_desc
  ON ai_chat_messages (created_at DESC);

