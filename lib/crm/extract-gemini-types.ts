export interface ExtractGeminiMessageContextItem {
  id: string;
  direction: 'inbound' | 'outbound';
  type: string;
  timestamp: string;
  text: string;
  mediaViewUrl?: string;
  mediaDownloadUrl?: string;
  mimeType?: string;
  fileName?: string;
}

export interface ExtractGeminiContext {
  conversationId: string;
  conversationPhone: string;
  messages: ExtractGeminiMessageContextItem[];
}

export interface ExtractGeminiRepositoryInput {
  conversationId: string;
}

export interface ExtractGeminiServiceInput {
  phone: string;
  conversationId: string;
  templateId: string;
  actorUserId?: string | null;
}

export interface ExtractGeminiServiceResult {
  note: {
    phoneE164: string;
    templateId: string;
    content: string;
    updatedAt: string;
  };
  extracted: string;
  meta: {
    provider: 'gemini';
    model: string;
    messagesUsed: number;
    imagesUsed: number;
  };
}

