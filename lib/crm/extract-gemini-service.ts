import { generateGeminiText } from '@/lib/ai/gemini';
import {
  getOrCreateDatabaseInformationTemplates,
  upsertDatabaseInformationNote,
} from '@/lib/crm/whatsapp-database';
import { extractAttachmentText } from '@/lib/ai/uploads';
import { normalizeToE164 } from '@/lib/whatsapp/phone';

import {
  loadExtractGeminiConversationContext,
} from '@/lib/crm/extract-gemini-repository';
import type {
  ExtractGeminiMessageContextItem,
  ExtractGeminiServiceInput,
  ExtractGeminiServiceResult,
} from '@/lib/crm/extract-gemini-types';

const MAX_CONTEXT_MESSAGES = 80;
const MAX_CONTEXT_IMAGES = 12;
const MAX_TEXT_LENGTH_PER_MESSAGE = 1200;
const MAX_INLINE_IMAGE_ATTACHMENTS = 4;
const MAX_INLINE_IMAGE_BYTES = 2 * 1024 * 1024;

function compactWhitespace(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

function firstNonEmptyString(values: Array<string | undefined>) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

function isImageMessage(item: ExtractGeminiMessageContextItem) {
  if (item.type === 'image') {
    return true;
  }

  const mime = item.mimeType?.toLowerCase() ?? '';
  return mime.startsWith('image/');
}

function formatMessageLine(item: ExtractGeminiMessageContextItem, index: number) {
  const text = compactWhitespace(item.text).slice(0, MAX_TEXT_LENGTH_PER_MESSAGE);
  const fallback = text || 'No text';

  return [
    `${index + 1}. direction=${item.direction}`,
    `type=${item.type}`,
    `timestamp=${item.timestamp}`,
    `text=${fallback}`,
  ].join(' | ');
}

function buildPrompt(options: {
  templateName: string;
  templatePrompt: string;
  phone: string;
  conversationPhone: string;
  messageLines: string[];
  imageLines: string[];
}) {
  const lines: string[] = [];

  lines.push('You are an extraction engine for CRM notepad updates.');
  lines.push('Use the template prompt as strict instruction.');
  lines.push('Use only provided WhatsApp conversation and image context.');
  lines.push('Do not fabricate values. If value is unavailable, return Not found.');
  lines.push('Return key-value output only, one field per line, no markdown code blocks.');
  lines.push('');
  lines.push(`Template Name: ${options.templateName}`);
  lines.push(`Client Phone (requested): ${options.phone}`);
  lines.push(`Conversation Phone (resolved): ${options.conversationPhone}`);
  lines.push('');
  lines.push('Template Prompt (authoritative instruction):');
  lines.push(options.templatePrompt);
  lines.push('');
  lines.push('Conversation Context (inbound + outbound):');
  lines.push(options.messageLines.length > 0 ? options.messageLines.join('\n') : 'No conversation messages found.');
  lines.push('');
  lines.push('Image Context:');
  lines.push(options.imageLines.length > 0 ? options.imageLines.join('\n') : 'No image references found.');

  return lines.join('\n');
}

function resolveImageUrl(item: ExtractGeminiMessageContextItem) {
  return firstNonEmptyString([item.mediaViewUrl, item.mediaDownloadUrl]);
}

async function buildInlineImageAttachments(imageItems: ExtractGeminiMessageContextItem[]) {
  const result: Array<{
    mimeType: string;
    dataBase64: string;
  }> = [];

  for (const item of imageItems) {
    if (result.length >= MAX_INLINE_IMAGE_ATTACHMENTS) {
      break;
    }

    const src = resolveImageUrl(item);
    if (!src) {
      continue;
    }

    try {
      const response = await fetch(src, {
        cache: 'no-store',
      });

      if (!response.ok) {
        continue;
      }

      const mimeFromHeader = response.headers.get('content-type')?.trim().toLowerCase() ?? '';
      const mimeFromMessage = item.mimeType?.trim().toLowerCase() ?? '';
      const mimeType = (mimeFromHeader || mimeFromMessage || 'image/jpeg').split(';')[0]?.trim() || 'image/jpeg';

      if (!mimeType.startsWith('image/')) {
        continue;
      }

      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length === 0 || bytes.length > MAX_INLINE_IMAGE_BYTES) {
        continue;
      }

      const extractedText = await extractAttachmentText({
        mimeType,
        data: bytes,
      });

      if (typeof extractedText === 'string' && extractedText.trim()) {
        // no-op: we only need to satisfy extraction pathway parity with existing upload pipeline.
      }

      result.push({
        mimeType,
        dataBase64: bytes.toString('base64'),
      });
    } catch {
      // best-effort: continue with remaining image messages.
    }
  }

  return result;
}

export async function runExtractGeminiForInformationTemplate(
  input: ExtractGeminiServiceInput,
): Promise<ExtractGeminiServiceResult> {
  const requestedPhone = input.phone.trim();
  if (!requestedPhone) {
    throw new Error('phone is required.');
  }

  const conversationId = input.conversationId.trim();
  if (!conversationId) {
    throw new Error('conversationId is required.');
  }

  const templateId = input.templateId.trim();
  if (!templateId) {
    throw new Error('templateId is required.');
  }

  const normalizedPhone = normalizeToE164(requestedPhone);
  const templates = await getOrCreateDatabaseInformationTemplates(normalizedPhone, input.actorUserId ?? null);
  const targetTemplate = templates.find((template) => template.id === templateId) ?? null;

  if (!targetTemplate) {
    throw new Error('Template was not found for this client.');
  }

  const templatePrompt = targetTemplate.prompt.trim();
  if (!templatePrompt) {
    throw new Error('Template prompt is required before extract.');
  }

  const context = await loadExtractGeminiConversationContext({ conversationId });
  const recentMessages = context.messages.slice(-MAX_CONTEXT_MESSAGES);

  const messageLines = recentMessages.map((item, index) => formatMessageLine(item, index));

  const imageLines = recentMessages
    .filter((item) => isImageMessage(item))
    .slice(-MAX_CONTEXT_IMAGES)
    .map((item, index) => {
      const url = resolveImageUrl(item);
      const fileName = item.fileName?.trim() || 'unknown';
      const mimeType = item.mimeType?.trim() || 'unknown';

      return `${index + 1}. direction=${item.direction} | timestamp=${item.timestamp} | file=${fileName} | mimeType=${mimeType} | url=${url || 'Not found'}`;
    });

  const prompt = buildPrompt({
    templateName: targetTemplate.name,
    templatePrompt,
    phone: normalizedPhone,
    conversationPhone: context.conversationPhone,
    messageLines,
    imageLines,
  });

  const inlineAttachments = await buildInlineImageAttachments(
    recentMessages
      .filter((item) => isImageMessage(item))
      .slice(-MAX_CONTEXT_IMAGES),
  );

  const generated = await generateGeminiText({
    prompt,
    history: [],
    attachments: inlineAttachments,
  });

  const extracted = generated.text.trim();
  if (!extracted) {
    throw new Error('Gemini returned empty extraction output.');
  }

  const note = await upsertDatabaseInformationNote(normalizedPhone, {
    templateId,
    content: extracted,
    updatedByUserId: input.actorUserId ?? null,
  });

  return {
    note,
    extracted,
    meta: {
      provider: 'gemini',
      model: generated.model,
      messagesUsed: recentMessages.length,
      imagesUsed: imageLines.length,
    },
  };
}

