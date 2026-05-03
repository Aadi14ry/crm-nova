import { getConversationById, getMessagesByConversation } from '@/lib/whatsapp/repository';

import type {
  ExtractGeminiContext,
  ExtractGeminiRepositoryInput,
  ExtractGeminiMessageContextItem,
} from '@/lib/crm/extract-gemini-types';

function toMessageContextItem(input: {
  id: string;
  direction: 'inbound' | 'outbound';
  type: string;
  timestamp: string;
  text: string;
  mediaViewUrl?: string;
  mediaDownloadUrl?: string;
  mimeType?: string;
  fileName?: string;
}): ExtractGeminiMessageContextItem {
  return {
    id: input.id,
    direction: input.direction,
    type: input.type,
    timestamp: input.timestamp,
    text: input.text,
    ...(input.mediaViewUrl ? { mediaViewUrl: input.mediaViewUrl } : {}),
    ...(input.mediaDownloadUrl ? { mediaDownloadUrl: input.mediaDownloadUrl } : {}),
    ...(input.mimeType ? { mimeType: input.mimeType } : {}),
    ...(input.fileName ? { fileName: input.fileName } : {}),
  };
}

export async function loadExtractGeminiConversationContext(
  input: ExtractGeminiRepositoryInput,
): Promise<ExtractGeminiContext> {
  const conversationId = input.conversationId.trim();
  if (!conversationId) {
    throw new Error('conversationId is required.');
  }

  const conversation = await getConversationById(conversationId);
  if (!conversation) {
    throw new Error('Conversation not found.');
  }

  const messages = await getMessagesByConversation(conversationId);
  const mapped = messages.map((message) =>
    toMessageContextItem({
      id: message.id,
      direction: message.direction,
      type: message.type,
      timestamp: message.timestamp,
      text: message.text,
      mediaViewUrl: message.mediaViewUrl,
      mediaDownloadUrl: message.mediaDownloadUrl,
      mimeType: message.mimeType,
      fileName: message.fileName,
    }),
  );

  return {
    conversationId,
    conversationPhone: conversation.phone,
    messages: mapped,
  };
}

