import { NextRequest, NextResponse } from 'next/server';

import { generateGeminiText, streamGeminiText } from '@/lib/ai/gemini';
import { formatCrmKnowledgeContext } from '@/lib/ai/crm-knowledge';
import {
  appendAiAttachments,
  appendAiMessage,
  createAiConversation,
  getAiConversationById,
  listAiMessages,
  maybeAutoTitleConversation,
} from '@/lib/ai/repository';
import {
  isAssistantNameIntent,
  NOVAAXIS_AI_NAME_RESPONSE,
} from '@/lib/ai/persona';
import {
  buildAttachmentPromptContext,
  extractAttachmentText,
  readRequestAttachments,
} from '@/lib/ai/uploads';
import { requireApiFeature } from '@/lib/users/api-session';
import type { AiGenerateRequest, AiGenerateResponse } from '@/lib/ai/types';

const MAX_PROMPT_LENGTH = 12000;
const MAX_INLINE_IMAGE_PREVIEW_BYTES = 2 * 1024 * 1024;

const TIME_SENSITIVE_QUERY_PATTERN = /\b(current|currently|latest|today|now|prime minister|pm|mayor|president|news|live)\b/i;
const FILE_EXTRACTION_QUERY_PATTERN = /\b(extract|parse|ocr|read|summari[sz]e|cv|resume|document|image|scan)\b/i;
const TIME_SENSITIVE_DISCLAIMER =
  'Note: I may not have guaranteed live real-time verification in this environment. Please verify critical current facts from official latest sources.\n\n';

function sseEvent(type: string, data: Record<string, unknown>) {
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}

function createJsonResponse(response: AiGenerateResponse) {
  return NextResponse.json(response, { status: 201 });
}

function parseStreamFlag(value: unknown) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value !== 'string') {
    return false;
  }

  const normalized = value.trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on';
}

function isTimeSensitiveQuery(query: string) {
  return TIME_SENSITIVE_QUERY_PATTERN.test(query);
}

function isFileExtractionQuery(query: string) {
  return FILE_EXTRACTION_QUERY_PATTERN.test(query);
}

function ensureTimeSensitiveDisclaimer(text: string, isTimeSensitive: boolean) {
  const normalized = text.trim();
  if (!isTimeSensitive) {
    return normalized;
  }

  if (!normalized) {
    return TIME_SENSITIVE_DISCLAIMER.trim();
  }

  const alreadyContainsGuard = /real[-\s]?time|verify|official\s+latest\s+sources|cannot\s+verify\s+current/i.test(
    normalized,
  );

  if (alreadyContainsGuard) {
    return normalized;
  }

  return `${TIME_SENSITIVE_DISCLAIMER}${normalized}`;
}

function buildReliabilityDirective(input: {
  userPrompt: string;
  attachmentCount: number;
  hasImageAttachment: boolean;
  hasDocumentAttachment: boolean;
  nowIso: string;
}) {
  const lines: string[] = [
    `Current UTC timestamp: ${input.nowIso}`,
    'Reliability rules: provide grounded answers, avoid guesses, and explicitly say when uncertain.',
  ];

  if (input.attachmentCount > 0) {
    lines.push(
      'Attachment rule: prioritize the CURRENTLY attached file(s) as the primary source of truth over earlier file discussions.',
      'If attached content is partially unreadable, state uncertainty instead of inventing details.',
      'Do not mix data from unrelated earlier attachments unless user explicitly asks to compare them.',
    );

    if (input.hasImageAttachment) {
      lines.push('Image rule: use visual/OCR reasoning directly from the image content.');
    }

    if (input.hasDocumentAttachment) {
      lines.push('Document rule: analyze attached PDF/DOCX content directly and keep extracted fields faithful to source text.');
    }

    if (isFileExtractionQuery(input.userPrompt)) {
      lines.push('Extraction format: return clean structured output with headings and bullet points; include only information visible in the file(s).');
    }
  }

  if (isTimeSensitiveQuery(input.userPrompt)) {
    lines.push('Time-sensitive fact rule: if you cannot verify current status with confidence, clearly say that the fact may be outdated and suggest verification.');
  }

  return lines.join('\n');
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireApiFeature('gemini');
    const { unauthorized, forbidden } = authResult;
    if (unauthorized) {
      return unauthorized;
    }

    if (forbidden) {
      return forbidden;
    }

    const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';

    let body: Partial<AiGenerateRequest> = {};
    let uploadedAttachments: Array<{
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      extractedText: string | null;
      metadata: Record<string, unknown>;
      isImage: boolean;
      dataBase64: string;
    }> = [];

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      body = {
        conversationId:
          typeof formData.get('conversationId') === 'string'
            ? String(formData.get('conversationId'))
            : undefined,
        message: typeof formData.get('message') === 'string' ? String(formData.get('message')) : '',
        stream: parseStreamFlag(formData.get('stream')),
      };

      const preparedFiles = await readRequestAttachments(formData);
      uploadedAttachments = await Promise.all(
        preparedFiles.map(async (file) => {
          const dataBase64 = file.data.toString('base64');
          const canInlinePreview = file.isImage && file.fileSizeBytes <= MAX_INLINE_IMAGE_PREVIEW_BYTES;

          return {
            fileName: file.fileName,
            mimeType: file.mimeType,
            fileSizeBytes: file.fileSizeBytes,
            extractedText: await extractAttachmentText({
              mimeType: file.mimeType,
              data: file.data,
            }),
            metadata: {
              source: 'chat-upload',
              ...(canInlinePreview
                ? {
                    inlinePreviewDataUrl: `data:${file.mimeType};base64,${dataBase64}`,
                  }
                : {}),
            },
            isImage: file.isImage,
            dataBase64,
          };
        }),
      );
    } else {
      body = await request.json() as Partial<AiGenerateRequest>;
    }

    const message = typeof body.message === 'string' ? body.message.trim() : '';

    const normalizedUserPrompt =
      message ||
      (uploadedAttachments.length > 0
        ? 'Please analyze the attached file(s) and extract accurate information strictly from them.'
        : '');
    const timeSensitiveQuery = isTimeSensitiveQuery(normalizedUserPrompt);
    const strictAttachmentFocus =
      uploadedAttachments.length > 0 && isFileExtractionQuery(normalizedUserPrompt);

    if (!message && uploadedAttachments.length === 0) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
    }

    if (message.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        { error: `Message is too long. Max ${MAX_PROMPT_LENGTH} characters.` },
        { status: 400 },
      );
    }

    let conversationId = body.conversationId?.trim();
    let conversation = conversationId
      ? await getAiConversationById(conversationId)
      : null;

    if (!conversation) {
      conversation = await createAiConversation({
        title: 'New chat',
        workspaceKey: 'shared',
        metadata: {
          mode: 'user-workspace',
          createdByRoute: '/api/ai/chat',
        },
      });
      conversationId = conversation.id;
    }

    if (!conversationId) {
      return NextResponse.json({ error: 'Failed to initialize conversation.' }, { status: 500 });
    }

    const userMessage = await appendAiMessage({
        conversationId,
        role: 'user',
        content: message || '[User uploaded attachment(s)]',
        provider: 'gemini',
        metadata: {
          source: 'ui',
        },
      });

    const persistedUserAttachments = uploadedAttachments.length > 0
      ? await appendAiAttachments({
        conversationId,
        messageId: userMessage.id,
        role: 'user',
        attachments: uploadedAttachments.map((item) => ({
          fileName: item.fileName,
          mimeType: item.mimeType,
          fileSizeBytes: item.fileSizeBytes,
          extractedText: item.extractedText,
          metadata: item.metadata,
        })),
      })
      : [];

    const userMessageWithAttachments = {
      ...userMessage,
      attachments: persistedUserAttachments,
    };

    if (isAssistantNameIntent(message)) {
      const assistantMessage = await appendAiMessage({
        conversationId,
        role: 'assistant',
        content: NOVAAXIS_AI_NAME_RESPONSE,
        provider: 'gemini',
        metadata: {
          source: 'persona-rule',
        },
      });

      const freshConversation = await getAiConversationById(conversationId);

      const response: AiGenerateResponse = {
        conversation: freshConversation ?? conversation,
        userMessage: userMessageWithAttachments,
        assistantMessage,
      };

      if (body.stream) {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const encoder = new TextEncoder();
            controller.enqueue(encoder.encode(sseEvent('meta', {
              conversation: response.conversation,
              userMessage: response.userMessage,
            })));
            controller.enqueue(encoder.encode(sseEvent('chunk', {
              text: response.assistantMessage.content,
            })));
            controller.enqueue(encoder.encode(sseEvent('done', {
              assistantMessage: response.assistantMessage,
            })));
            controller.close();
          },
        });

        return new NextResponse(stream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
          },
        });
      }

      return createJsonResponse(response);
    }

    const historyMessages = await listAiMessages(conversationId, 40);
    const userMessageCount = historyMessages.filter((item) => item.role === 'user').length;

    const crmKnowledgeContext = formatCrmKnowledgeContext(normalizedUserPrompt);
    const attachmentContext = buildAttachmentPromptContext(
      uploadedAttachments.map((item) => ({
        fileName: item.fileName,
        mimeType: item.mimeType,
        extractedText: item.extractedText,
        isImage: item.isImage,
      })),
    );

    const reliabilityDirective = buildReliabilityDirective({
      userPrompt: normalizedUserPrompt,
      attachmentCount: uploadedAttachments.length,
      hasImageAttachment: uploadedAttachments.some((item) => item.isImage),
      hasDocumentAttachment: uploadedAttachments.some((item) => !item.isImage),
      nowIso: new Date().toISOString(),
    });

    const includeHistoricalAttachmentContext = uploadedAttachments.length === 0;
    const historyWindow = strictAttachmentFocus ? 6 : uploadedAttachments.length > 0 ? 10 : 20;

    const enrichedPrompt = [
      reliabilityDirective,
      `User request:\n${normalizedUserPrompt}`,
      crmKnowledgeContext,
      attachmentContext,
    ]
      .filter((value) => value && value.trim().length > 0)
      .join('\n\n');

    const history = historyMessages
      .filter((item) => item.id !== userMessage.id)
      .filter((item) => (strictAttachmentFocus ? item.role === 'user' : true))
      .slice(-historyWindow)
      .map((item) => ({
        role: item.role,
        content: [
          item.content,
          includeHistoricalAttachmentContext && item.attachments.length > 0
            ? buildAttachmentPromptContext(
                item.attachments.map((attachment) => ({
                  fileName: attachment.fileName,
                  mimeType: attachment.mimeType,
                  extractedText: attachment.extractedText,
                  isImage: attachment.mimeType.startsWith('image/'),
                })),
              )
            : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
      }));

    if (body.stream) {
      const encoder = new TextEncoder();

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            controller.enqueue(encoder.encode(sseEvent('meta', {
              conversation,
              userMessage: userMessageWithAttachments,
            })));

            const timeSensitivePrefix = timeSensitiveQuery ? TIME_SENSITIVE_DISCLAIMER : '';
            if (timeSensitivePrefix) {
              controller.enqueue(encoder.encode(sseEvent('chunk', {
                text: timeSensitivePrefix,
              })));
            }

            const inlineAttachments = uploadedAttachments.map((attachment) => ({
              mimeType: attachment.mimeType,
              dataBase64: attachment.dataBase64,
            }));

            let emittedAssistantText = '';
            let usedStreamFallback = false;

            const emitChunk = (text: string) => {
              if (!text) {
                return;
              }

              emittedAssistantText += text;
              controller.enqueue(encoder.encode(sseEvent('chunk', {
                text,
              })));
            };

            let generated;
            try {
              generated = await streamGeminiText({
                prompt: enrichedPrompt || normalizedUserPrompt,
                history,
                attachments: inlineAttachments,
                onChunk(chunk) {
                  emitChunk(chunk);
                },
              });
            } catch (streamError) {
              usedStreamFallback = true;

              const fallback = await generateGeminiText({
                prompt: enrichedPrompt || normalizedUserPrompt,
                history,
                attachments: inlineAttachments,
              });

              const fallbackText = fallback.text.trim();
              if (fallbackText) {
                const delta = fallbackText.startsWith(emittedAssistantText)
                  ? fallbackText.slice(emittedAssistantText.length)
                  : emittedAssistantText
                    ? `\n\n${fallbackText}`
                    : fallbackText;

                emitChunk(delta);
              }

              generated = {
                ...fallback,
                text: fallbackText,
                raw: {
                  ...(fallback.raw ?? {}),
                  streamFallback: true,
                  streamError: streamError instanceof Error ? streamError.message : 'Unknown stream error',
                },
              };
            }

            const assistantMessage = await appendAiMessage({
              conversationId,
              role: 'assistant',
              content: ensureTimeSensitiveDisclaimer(generated.text, timeSensitiveQuery),
              provider: generated.provider,
              model: generated.model,
              tokenUsage: generated.tokenUsage,
              latencyMs: generated.latencyMs,
              metadata: {
                source: usedStreamFallback ? 'gemini-stream-fallback' : 'gemini-stream',
                streamFallback: usedStreamFallback,
                usage: generated.tokenUsage,
              },
            });

            if (userMessageCount <= 2) {
              await maybeAutoTitleConversation(conversationId);
            }

            const freshConversation = await getAiConversationById(conversationId);

            controller.enqueue(encoder.encode(sseEvent('done', {
              conversation: freshConversation ?? conversation,
              assistantMessage,
            })));
            controller.close();
          } catch (streamError) {
            const streamMessage = streamError instanceof Error
              ? streamError.message
              : 'Failed to stream AI response';
            controller.enqueue(encoder.encode(sseEvent('error', {
              error: streamMessage,
            })));
            controller.close();
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const generated = await generateGeminiText({
      prompt: enrichedPrompt || normalizedUserPrompt,
      history,
      attachments: uploadedAttachments.map((attachment) => ({
        mimeType: attachment.mimeType,
        dataBase64: attachment.dataBase64,
      })),
    });

    const assistantMessage = await appendAiMessage({
      conversationId,
      role: 'assistant',
      content: ensureTimeSensitiveDisclaimer(generated.text, timeSensitiveQuery),
      provider: generated.provider,
      model: generated.model,
      tokenUsage: generated.tokenUsage,
      latencyMs: generated.latencyMs,
      metadata: {
        source: 'gemini',
        usage: generated.tokenUsage,
      },
    });

    if (userMessageCount <= 2) {
      await maybeAutoTitleConversation(conversationId);
    }

    const freshConversation = await getAiConversationById(conversationId);

    const response: AiGenerateResponse = {
      conversation: freshConversation ?? conversation,
      userMessage: userMessageWithAttachments,
      assistantMessage,
    };

    return createJsonResponse(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate AI response';
    const isConfigError = message.toLowerCase().includes('missing ai environment variables');

    return NextResponse.json(
      {
        error: message,
      },
      { status: isConfigError ? 500 : 502 },
    );
  }
}

