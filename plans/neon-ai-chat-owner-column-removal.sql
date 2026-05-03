-- Migration: remove per-user ownership from AI chat conversations
-- Target behavior: fully shared conversations across all authorized users.

BEGIN;

SET lock_timeout = '5s';
SET statement_timeout = '120s';

DROP INDEX IF EXISTS idx_ai_chat_conversations_owner_last_message;

ALTER TABLE ai_chat_conversations
  DROP COLUMN IF EXISTS owner_user_id;

COMMIT;

