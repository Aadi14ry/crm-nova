export type AiChatRole = 'user' | 'assistant' | 'system';

export type AiAttachmentRole = 'user' | 'assistant';

export interface AiChatAttachment {
  id: string;
  conversationId: string;
  messageId: string;
  role: AiAttachmentRole;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AiChatConversationSummary {
  id: string;
  workspaceKey: string;
  title: string;
  lastMessagePreview: string;
  lastMessageAt: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiChatMessage {
  id: string;
  conversationId: string;
  role: AiChatRole;
  content: string;
  model: string | null;
  provider: string;
  tokenUsage: Record<string, unknown>;
  latencyMs: number | null;
  error: string | null;
  metadata: Record<string, unknown>;
  attachments: AiChatAttachment[];
  createdAt: string;
}

export interface AiAppendMessageInput {
  conversationId: string;
  role: AiChatRole;
  content: string;
  provider?: string;
  model?: string;
  tokenUsage?: Record<string, unknown>;
  latencyMs?: number;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface AiAttachmentInput {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AiCreateConversationInput {
  title?: string;
  workspaceKey?: string;
  metadata?: Record<string, unknown>;
}

export interface AiUpdateConversationInput {
  title?: string;
  archivedAt?: string | null;
  deletedAt?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AiGenerateRequest {
  conversationId?: string;
  message: string;
  stream?: boolean;
}

export interface AiGenerateResponse {
  conversation: AiChatConversationSummary;
  userMessage: AiChatMessage;
  assistantMessage: AiChatMessage;
}

