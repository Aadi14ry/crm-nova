'use client';

import {
  Fragment,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronDown,
  Clock,
  Copy,
  FileText,
  Image as ImageIcon,
  Loader,
  Menu,
  MoreVertical,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils';

interface MessageAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText?: string | null;
  metadata?: Record<string, unknown>;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  attachments: MessageAttachment[];
  error?: string;
}

interface ChatSession {
  id: string;
  title: string;
  lastMessage: string;
  timestamp: Date;
  messageCount: number;
}

interface ApiConversation {
  id: string;
  title: string;
  lastMessagePreview: string;
  lastMessageAt: string;
  messageCount: number;
}

interface ApiAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText?: string | null;
  metadata?: Record<string, unknown>;
}

interface ApiMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
  attachments?: ApiAttachment[];
  error?: string | null;
}

interface ApiChatResponse {
  conversation?: ApiConversation;
  userMessage?: ApiMessage;
  assistantMessage?: ApiMessage;
  error?: string;
}

interface SuggestionChip {
  id: string;
  text: string;
}

const MAX_FILES_PER_MESSAGE = 5;
const MAX_FILE_BYTES = 12 * 1024 * 1024;

const SUPPORTED_UPLOAD_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

const INITIAL_SUGGESTIONS: SuggestionChip[] = [
  { id: '1', text: 'What is a CRM and why is it important for business?' },
  { id: '2', text: 'Explain lead qualification workflow in a CRM system' },
  { id: '3', text: 'Draft a customer follow-up email for unpaid invoices' },
  { id: '4', text: 'Summarize this document for me after I upload it' },
  { id: '5', text: 'What is your name?' },
  { id: '6', text: 'Give me a weekly plan to improve sales operations' },
];

function mapConversation(api: ApiConversation): ChatSession {
  return {
    id: api.id,
    title: api.title,
    lastMessage: api.lastMessagePreview,
    timestamp: new Date(api.lastMessageAt),
    messageCount: api.messageCount,
  };
}

function mapAttachment(attachment: ApiAttachment): MessageAttachment {
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    fileSizeBytes: attachment.fileSizeBytes,
    extractedText: attachment.extractedText ?? null,
    metadata: attachment.metadata,
  };
}

function readAttachmentPreviewUrl(attachment: MessageAttachment): string | null {
  const value = attachment.metadata?.inlinePreviewDataUrl;
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();
  if (!normalized.startsWith('data:image/')) {
    return null;
  }

  return normalized;
}

function normalizeInlineMarkdown(raw: string) {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function renderAssistantContent(content: string): ReactNode {
  const text = content.trim();
  if (!text) {
    return null;
  }

  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let paragraphBuffer: string[] = [];
  let listBuffer: Array<{ ordered: boolean; text: string }> = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length === 0) {
      return;
    }

    const joined = normalizeInlineMarkdown(paragraphBuffer.join(' ').trim());
    if (joined) {
      blocks.push(
        <p key={`p-${blocks.length}`} className="whitespace-pre-wrap text-sm leading-7 text-slate-800">
          {joined}
        </p>,
      );
    }

    paragraphBuffer = [];
  };

  const flushList = () => {
    if (listBuffer.length === 0) {
      return;
    }

    const ordered = listBuffer[0].ordered;
    const items = listBuffer.map((item) => normalizeInlineMarkdown(item.text));

    blocks.push(
      ordered ? (
        <ol key={`ol-${blocks.length}`} className="list-decimal space-y-1 pl-5 text-sm leading-7 text-slate-800">
          {items.map((item, idx) => (
            <li key={`oli-${blocks.length}-${idx}`}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul key={`ul-${blocks.length}`} className="list-disc space-y-1 pl-5 text-sm leading-7 text-slate-800">
          {items.map((item, idx) => (
            <li key={`uli-${blocks.length}-${idx}`}>{item}</li>
          ))}
        </ul>
      ),
    );

    listBuffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const depth = headingMatch[1].length;
      const headingText = normalizeInlineMarkdown(headingMatch[2]);
      if (depth === 1) {
        blocks.push(
          <h1 key={`h1-${blocks.length}`} className="mt-1 text-lg font-semibold leading-8 text-slate-900">
            {headingText}
          </h1>,
        );
      } else if (depth === 2) {
        blocks.push(
          <h2 key={`h2-${blocks.length}`} className="mt-1 text-base font-semibold leading-7 text-slate-900">
            {headingText}
          </h2>,
        );
      } else {
        blocks.push(
          <h3 key={`h3-${blocks.length}`} className="mt-1 text-sm font-semibold leading-6 text-slate-900">
            {headingText}
          </h3>,
        );
      }
      continue;
    }

    const orderedListMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (orderedListMatch) {
      flushParagraph();
      if (listBuffer.length > 0 && !listBuffer[0].ordered) {
        flushList();
      }
      listBuffer.push({ ordered: true, text: orderedListMatch[1] });
      continue;
    }

    const unorderedListMatch = line.match(/^[-*]\s+(.+)$/);
    if (unorderedListMatch) {
      flushParagraph();
      if (listBuffer.length > 0 && listBuffer[0].ordered) {
        flushList();
      }
      listBuffer.push({ ordered: false, text: unorderedListMatch[1] });
      continue;
    }

    if (/^\*\*[^*]+\*\*$/.test(line)) {
      flushParagraph();
      flushList();
      const headingText = normalizeInlineMarkdown(line);
      blocks.push(
        <h3 key={`h3b-${blocks.length}`} className="mt-1 text-sm font-semibold leading-6 text-slate-900">
          {headingText}
        </h3>,
      );
      continue;
    }

    if (listBuffer.length > 0) {
      flushList();
    }

    paragraphBuffer.push(line);
  }

  flushParagraph();
  flushList();

  if (blocks.length === 0) {
    return (
      <p className="whitespace-pre-wrap text-sm leading-7 text-slate-800">{normalizeInlineMarkdown(text)}</p>
    );
  }

  return (
    <div className="space-y-2">
      {blocks.map((block, index) => (
        <Fragment key={`block-${index}`}>{block}</Fragment>
      ))}
    </div>
  );
}

function AttachmentTile(props: {
  attachment: MessageAttachment;
  isUser: boolean;
}) {
  const { attachment, isUser } = props;
  const previewUrl = attachment.mimeType.startsWith('image/')
    ? readAttachmentPreviewUrl(attachment)
    : null;

  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2 text-xs',
        isUser ? 'border-white/30 bg-white/10 text-white' : 'border-slate-300 bg-white text-slate-700',
      )}
    >
      <div className="flex items-center gap-2">
        {attachment.mimeType.startsWith('image/') ? (
          <ImageIcon className="h-3.5 w-3.5" />
        ) : (
          <FileText className="h-3.5 w-3.5" />
        )}
        <span className="truncate font-medium">{attachment.fileName}</span>
        <span className="ml-auto opacity-80">{formatFileSize(attachment.fileSizeBytes)}</span>
      </div>

      {previewUrl && (
        <div className="mt-2 overflow-hidden rounded-md border border-black/5 bg-black/5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={attachment.fileName}
            className="max-h-72 w-full rounded-md object-contain"
            loading="lazy"
          />
        </div>
      )}

      {attachment.extractedText && (
        <p className="mt-1 line-clamp-2 opacity-80">{attachment.extractedText}</p>
      )}
    </div>
  );
}

function mapMessage(api: ApiMessage): Message | null {
  if (api.role !== 'user' && api.role !== 'assistant') {
    return null;
  }

  return {
    id: api.id,
    role: api.role,
    content: api.content,
    timestamp: new Date(api.createdAt),
    attachments: Array.isArray(api.attachments) ? api.attachments.map(mapAttachment) : [],
    error: typeof api.error === 'string' ? api.error : undefined,
  };
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }

  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function isSupportedFileType(mimeType: string) {
  return SUPPORTED_UPLOAD_TYPES.has(mimeType.toLowerCase());
}

async function parseApiJson(response: Response) {
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();

  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error('API returned non-JSON response. Please restart dev server and retry.');
  }

  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid JSON response from API. Please restart dev server and retry.');
  }
}

export function GeminiWorkspace() {
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatSession[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [lastUserPrompt, setLastUserPrompt] = useState<string>('');
  const localPreviewObjectUrlsRef = useRef<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeStreamAbortRef = useRef<AbortController | null>(null);

  const refreshConversations = async (nextConversationId?: string | null) => {
    const response = await fetch('/api/ai/conversations?workspaceKey=shared&limit=200', {
      cache: 'no-store',
    });

    const data = await parseApiJson(response);
    if (!response.ok) {
      throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to load conversations');
    }

    const list = Array.isArray(data?.conversations)
      ? (data.conversations as ApiConversation[]).map(mapConversation)
      : [];

    setChatHistory(list);

    if (typeof nextConversationId === 'string' && nextConversationId.trim()) {
      setCurrentChatId(nextConversationId);
      return;
    }

    if (!currentChatId && list[0]) {
      setCurrentChatId(list[0].id);
    }
  };

  const loadConversationMessages = async (conversationId: string) => {
    setIsLoadingConversation(true);

    try {
      const response = await fetch(
        `/api/ai/conversations?id=${encodeURIComponent(conversationId)}&includeMessages=true&limit=300`,
        {
          cache: 'no-store',
        },
      );

      const data = await parseApiJson(response);
      if (!response.ok) {
        throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to load conversation messages');
      }

      const parsed = Array.isArray(data?.messages)
        ? (data.messages as ApiMessage[])
            .map(mapMessage)
            .filter((item): item is Message => Boolean(item))
        : [];

      setMessages(parsed);
      setStatusNotice(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load conversation messages';
      setApiError(message);
      setStatusNotice('Unable to load previous messages. You can still start a new chat.');
      setMessages([]);
    } finally {
      setIsLoadingConversation(false);
    }
  };

  const handleRetryLoad = async () => {
    setApiError(null);
    setStatusNotice(null);

    try {
      await refreshConversations(currentChatId);
      if (currentChatId) {
        await loadConversationMessages(currentChatId);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Retry failed';
      setApiError(message);
      setStatusNotice('Retry failed. Please check AI server/environment setup.');
    }
  };

  useEffect(() => {
    let disposed = false;

    const bootstrap = async () => {
      setIsBootstrapping(true);
      setApiError(null);

      try {
        const statusResponse = await fetch('/api/ai/status', { cache: 'no-store' });
        const statusData = await parseApiJson(statusResponse);

        if (!statusResponse.ok || !statusData?.configured) {
          const missing = Array.isArray(statusData?.missing) ? statusData.missing.join(', ') : 'GEMINI_API_KEY';
          throw new Error(`AI is not configured. Missing: ${missing}`);
        }

        const response = await fetch('/api/ai/conversations?workspaceKey=shared&limit=200', {
          cache: 'no-store',
        });
        const data = await parseApiJson(response);

        if (!response.ok) {
          throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to load conversations');
        }

        const list = Array.isArray(data?.conversations)
          ? (data.conversations as ApiConversation[]).map(mapConversation)
          : [];

        if (!disposed) {
          setChatHistory(list);
          if (list[0]) {
            setCurrentChatId(list[0].id);
          }
        }
      } catch (error) {
        if (!disposed) {
          const message = error instanceof Error ? error.message : 'Failed to initialize AI workspace';
          setApiError(message);
          setStatusNotice('AI backend is unavailable. Configure env and retry.');
        }
      } finally {
        if (!disposed) {
          setIsBootstrapping(false);
        }
      }
    };

    void bootstrap();

    return () => {
      disposed = true;
      activeStreamAbortRef.current?.abort();
      activeStreamAbortRef.current = null;

      for (const objectUrl of localPreviewObjectUrlsRef.current) {
        URL.revokeObjectURL(objectUrl);
      }
      localPreviewObjectUrlsRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!currentChatId) {
      return;
    }

    void loadConversationMessages(currentChatId);
  }, [currentChatId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleNewChat = async () => {
    setInput('');
    setSelectedFiles([]);
    setApiError(null);
    setStatusNotice(null);

    try {
      const response = await fetch('/api/ai/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: 'New chat' }),
      });

      const data = await parseApiJson(response);
      if (!response.ok) {
        throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to create conversation');
      }

      const created = data?.conversation as ApiConversation | undefined;
      const nextId = created?.id;

      setCurrentChatId(typeof nextId === 'string' ? nextId : null);
      setMessages([]);
      setSidebarOpen(false);
      await refreshConversations(nextId ?? null);
      return typeof nextId === 'string' ? nextId : null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create conversation';
      setApiError(message);
      setStatusNotice('Unable to start a new chat. Please retry.');
      return null;
    }
  };

  const handleLoadChat = (chatId: string) => {
    setCurrentChatId(chatId);
    setSidebarOpen(false);
    setApiError(null);
    setStatusNotice(null);
  };

  const mergeSelectedFiles = (incoming: File[]) => {
    const next = [...selectedFiles];
    for (const file of incoming) {
      const exists = next.some(
        (item) =>
          item.name === file.name && item.size === file.size && item.lastModified === file.lastModified,
      );
      if (!exists) {
        next.push(file);
      }
    }

    return next;
  };

  const handleAttachmentFiles = (incomingFiles: FileList | null) => {
    if (!incomingFiles || incomingFiles.length === 0) {
      return;
    }

    const incoming = Array.from(incomingFiles);

    const invalidType = incoming.find((file) => !isSupportedFileType(file.type));
    if (invalidType) {
      setApiError(`Unsupported file type: ${invalidType.type || invalidType.name}`);
      return;
    }

    const tooLarge = incoming.find((file) => file.size > MAX_FILE_BYTES);
    if (tooLarge) {
      setApiError(`File ${tooLarge.name} is too large. Max ${Math.floor(MAX_FILE_BYTES / (1024 * 1024))}MB.`);
      return;
    }

    const merged = mergeSelectedFiles(incoming);
    if (merged.length > MAX_FILES_PER_MESSAGE) {
      setApiError(`Maximum ${MAX_FILES_PER_MESSAGE} files per message are allowed.`);
      return;
    }

    setSelectedFiles(merged);
    setApiError(null);
  };

  const removeSelectedFile = (file: File) => {
    setSelectedFiles((prev) =>
      prev.filter(
        (item) =>
          !(item.name === file.name && item.size === file.size && item.lastModified === file.lastModified),
      ),
    );
  };

  const handleStopGeneration = () => {
    activeStreamAbortRef.current?.abort();
    activeStreamAbortRef.current = null;
    setIsLoading(false);
    setIsStreaming(false);
    setStatusNotice('Generation stopped.');
  };

  const handleSendMessage = async (textOverride?: string) => {
    const messageText = typeof textOverride === 'string' ? textOverride.trim() : input.trim();
    const attachmentsForSend = textOverride ? [] : selectedFiles;
    if (!messageText && attachmentsForSend.length === 0) {
      return;
    }

    setApiError(null);
    setStatusNotice(null);

    let conversationIdForSend = currentChatId;
    if (!conversationIdForSend) {
      conversationIdForSend = await handleNewChat();
    }

    if (!conversationIdForSend) {
      return;
    }

    const optimisticUserMessage: Message = {
      id: `tmp-user-${Date.now()}`,
      role: 'user',
      content: messageText || '[User uploaded attachment(s)]',
      timestamp: new Date(),
      attachments: attachmentsForSend.map((file, index) => ({
        ...(file.type.startsWith('image/')
          ? (() => {
              const objectUrl = URL.createObjectURL(file);
              localPreviewObjectUrlsRef.current.add(objectUrl);
              return {
                metadata: {
                  inlinePreviewDataUrl: objectUrl,
                  previewObjectUrl: true,
                },
              };
            })()
          : {}),
        id: `tmp-attachment-${Date.now()}-${index}`,
        fileName: file.name,
        mimeType: file.type,
        fileSizeBytes: file.size,
        extractedText: null,
      })),
    };

    const optimisticAssistantId = `tmp-assistant-${Date.now() + 1}`;
    const optimisticAssistantMessage: Message = {
      id: optimisticAssistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      attachments: [],
    };

    const releaseOptimisticPreviewUrls = () => {
      for (const attachment of optimisticUserMessage.attachments) {
        const preview = readAttachmentPreviewUrl(attachment);
        const isObjectUrl = Boolean(attachment.metadata?.previewObjectUrl);
        if (preview && isObjectUrl && localPreviewObjectUrlsRef.current.has(preview)) {
          URL.revokeObjectURL(preview);
          localPreviewObjectUrlsRef.current.delete(preview);
        }
      }
    };

    setMessages((prev) => [...prev, optimisticUserMessage, optimisticAssistantMessage]);
    setIsLoading(true);
    setIsStreaming(true);
    setLastUserPrompt(messageText);

    if (!textOverride) {
      setInput('');
      setSelectedFiles([]);
    }

    const controller = new AbortController();
    activeStreamAbortRef.current = controller;
    let streamedAnyAssistantChunk = false;

    try {
      const formData = new FormData();
      formData.set('conversationId', conversationIdForSend);
      formData.set('message', messageText);
      formData.set('stream', 'true');
      attachmentsForSend.forEach((file) => {
        formData.append('files', file, file.name);
      });

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = await parseApiJson(response);
        throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to generate response');
      }

      if (!response.body) {
        throw new Error('Streaming response body is unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let latestConversationId = conversationIdForSend;

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const segments = buffer.split('\n\n');
        buffer = segments.pop() ?? '';

        for (const segment of segments) {
          const lines = segment
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);

          if (lines.length === 0) {
            continue;
          }

          const eventLine = lines.find((line) => line.startsWith('event:'));
          const dataLines = lines
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim());

          const eventName = eventLine ? eventLine.slice(6).trim() : 'message';
          const rawPayload = dataLines.join('\n');

          if (!rawPayload) {
            continue;
          }

          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(rawPayload) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'meta') {
            const conversation = payload.conversation as ApiConversation | undefined;
            const userMessage = payload.userMessage as ApiMessage | undefined;
            if (conversation?.id) {
              latestConversationId = conversation.id;
              setCurrentChatId(conversation.id);
            }

            const mappedUser = userMessage ? mapMessage(userMessage) : null;
            if (mappedUser) {
              releaseOptimisticPreviewUrls();
              setMessages((prev) =>
                prev.map((item) => (item.id === optimisticUserMessage.id ? mappedUser : item)),
              );
            }
          }

          if (eventName === 'chunk') {
            const chunk = typeof payload.text === 'string' ? payload.text : '';
            if (chunk) {
              streamedAnyAssistantChunk = true;
              setMessages((prev) =>
                prev.map((item) =>
                  item.id === optimisticAssistantId
                    ? {
                        ...item,
                        content: `${item.content}${chunk}`,
                      }
                    : item,
                ),
              );
            }
          }

          if (eventName === 'done') {
            const conversation = payload.conversation as ApiConversation | undefined;
            const assistantMessage = payload.assistantMessage as ApiMessage | undefined;

            if (conversation?.id) {
              latestConversationId = conversation.id;
              setCurrentChatId(conversation.id);
            }

            const mappedAssistant = assistantMessage ? mapMessage(assistantMessage) : null;
            if (mappedAssistant) {
              setMessages((prev) =>
                prev.map((item) => (item.id === optimisticAssistantId ? mappedAssistant : item)),
              );
            }
          }

          if (eventName === 'error') {
            const errorMessage =
              typeof payload.error === 'string' ? payload.error : 'Failed to stream AI response';
            throw new Error(errorMessage);
          }
        }
      }

      try {
        await refreshConversations(latestConversationId);
      } catch (syncError) {
        const syncMessage = syncError instanceof Error ? syncError.message : 'Failed to refresh conversations';
        setApiError(syncMessage);
      }

      if (latestConversationId) {
        try {
          await loadConversationMessages(latestConversationId);
        } catch (syncError) {
          const syncMessage = syncError instanceof Error
            ? syncError.message
            : 'Failed to refresh conversation messages';

          if (!streamedAnyAssistantChunk) {
            throw syncError;
          }

          setApiError(syncMessage);
          setStatusNotice('Reply generated, but conversation sync partially failed. Refresh to resync.');
        }
      }
    } catch (error) {
      releaseOptimisticPreviewUrls();

      if (controller.signal.aborted) {
        setStatusNotice('Generation stopped.');
      } else {
        const message = error instanceof Error ? error.message : 'Failed to generate AI response';
        setApiError(message);
        setStatusNotice(
          streamedAnyAssistantChunk
            ? 'Reply generated, but a post-sync step failed. Refresh to sync latest state.'
            : 'Message send failed. You can retry now.',
        );

        setMessages((prev) =>
          prev.map((item) =>
            item.id === optimisticAssistantId
              ? {
                  ...item,
                  content: streamedAnyAssistantChunk
                    ? item.content || 'Reply received, but sync failed. Please refresh this chat.'
                    : item.content || 'Response failed. Please retry.',
                  error: message,
                }
              : item,
          ),
        );
      }
    } finally {
      releaseOptimisticPreviewUrls();
      setIsLoading(false);
      setIsStreaming(false);
      activeStreamAbortRef.current = null;
    }
  };

  const handleCopyMessage = (content: string) => {
    void navigator.clipboard.writeText(content);
  };

  const renderMessageText = (message: Message) => {
    const content = message.content || (isStreaming && message.role === 'assistant' ? '...' : '');

    if (!content) {
      return null;
    }

    if (message.role === 'assistant') {
      return renderAssistantContent(content);
    }

    return <p className="whitespace-pre-wrap text-sm leading-relaxed">{content}</p>;
  };

  const handleDeleteChat = (chatId: string, e: ReactMouseEvent | ReactKeyboardEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this conversation?')) {
      return;
    }

    void (async () => {
      try {
        const response = await fetch(`/api/ai/conversations/${encodeURIComponent(chatId)}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
        });
        const fallbackResponse = await fetch(`/api/ai/conversations?id=${encodeURIComponent(chatId)}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        const data = response.ok ? await parseApiJson(response) : await parseApiJson(fallbackResponse);
        const finalOk = response.ok || fallbackResponse.ok;

        if (!finalOk) {
          throw new Error(typeof data?.error === 'string' ? data.error : 'Failed to delete conversation');
        }

        const nextHistory = chatHistory.filter((c) => c.id !== chatId);
        setChatHistory(nextHistory);

        if (currentChatId === chatId) {
          const next = nextHistory[0]?.id ?? null;
          setCurrentChatId(next);
          setMessages([]);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to delete conversation';
        setApiError(message);
        setStatusNotice('Delete failed. Please retry.');
      }
    })();
  };

  const isEmpty = messages.length === 0;
  const filteredHistory = useMemo(
    () => chatHistory.filter((chat) => chat.title.toLowerCase().includes(searchQuery.toLowerCase())),
    [chatHistory, searchQuery],
  );

  return (
    <div
      className="relative flex h-full min-h-0 w-full overflow-hidden bg-white"
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragActive(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        if (event.currentTarget.contains(event.relatedTarget as Node)) {
          return;
        }
        setIsDragActive(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragActive(false);
        handleAttachmentFiles(event.dataTransfer.files);
      }}
    >
      {isDragActive && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-blue-600/8 backdrop-blur-[1px]">
          <div className="rounded-xl border border-blue-300 bg-white px-6 py-5 text-center shadow-lg">
            <p className="text-sm font-semibold text-blue-700">Drop files to attach</p>
            <p className="mt-1 text-xs text-slate-500">Supports PNG, JPG, WEBP, PDF, DOCX, TXT</p>
          </div>
        </div>
      )}

      {sidebarOpen && (
        <div
          className="absolute inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'absolute inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-slate-50 shadow-xl transition-transform duration-300 ease-out md:relative md:z-auto md:h-full md:w-72 md:max-w-none md:translate-x-0 md:shadow-none',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex-shrink-0 border-b border-slate-200 p-4">
          <div className="mb-3 flex items-center justify-between md:hidden">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Conversations</p>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100"
              aria-label="Close chat history"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={() => {
              void handleNewChat();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-100"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        <div className="flex-shrink-0 border-b border-slate-200 p-4">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search chats..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-4 text-sm placeholder-slate-400 focus:border-nova-blue focus:outline-none focus:ring-1 focus:ring-nova-blue"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain crm-scrollbar">
          <div className="space-y-2 p-4">
            {isBootstrapping && (
              <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">
                <div className="flex items-center gap-2">
                  <Loader className="h-4 w-4 animate-spin" />
                  Loading conversations...
                </div>
              </div>
            )}

            {statusNotice && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {statusNotice}
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className="ml-2 inline-flex items-center rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                >
                  Retry
                </button>
              </div>
            )}

            {filteredHistory.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                {searchQuery ? 'No chats found' : 'No chat history'}
              </p>
            ) : (
              filteredHistory.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => handleLoadChat(chat.id)}
                  className={cn(
                    'group relative w-full rounded-lg border px-4 py-3 text-left transition-all',
                    currentChatId === chat.id
                      ? 'border-nova-blue/30 bg-nova-blue/10'
                      : 'border-transparent hover:bg-slate-200',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{chat.title}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{chat.lastMessage}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {chat.timestamp.toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                    <div
                      onClick={(e) => handleDeleteChat(chat.id, e)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          handleDeleteChat(chat.id, e);
                        }
                      }}
                      className="cursor-pointer rounded p-1 text-slate-400 opacity-0 transition-colors group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
                      title="Delete chat"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex-shrink-0 border-t border-slate-200 p-4">
          <p className="text-center text-xs text-slate-500">NovaAxis AI</p>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex-shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 md:hidden"
                aria-label="Open chat history"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-slate-900">NovaAxis AI</h1>
                <p className="text-xs text-slate-500">Assistant with contextual memory and file understanding</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!lastUserPrompt || isLoading) {
                  return;
                }
                void handleSendMessage(lastUserPrompt);
              }}
              disabled={!lastUserPrompt || isLoading}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition',
                !lastUserPrompt || isLoading
                  ? 'cursor-not-allowed border-slate-200 text-slate-400'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100',
              )}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry last prompt
            </button>
          </div>
        </div>

        <div className="crm-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6">
          {isLoadingConversation && (
            <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <Loader className="h-4 w-4 animate-spin" />
                Loading conversation messages...
              </div>
            </div>
          )}

          {apiError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{apiError}</div>}

          {isEmpty ? (
            <div className="flex min-h-full flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-cyan-100">
                <Sparkles className="h-8 w-8 text-blue-600" />
              </div>
              <h2 className="mb-2 text-2xl font-semibold text-slate-900">Start chatting with NovaAxis AI</h2>
              <p className="mb-8 max-w-md text-slate-500">
                Ask general questions, upload files, and get reliable CRM concept guidance.
              </p>

              <div className="grid w-full max-w-2xl grid-cols-1 gap-3 md:grid-cols-2">
                {INITIAL_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    onClick={() => {
                      void handleSendMessage(suggestion.text);
                    }}
                    className="group relative rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-blue-300 hover:bg-blue-50 hover:shadow-md"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-1 flex-shrink-0">
                        <Sparkles className="h-4 w-4 text-blue-500 group-hover:text-blue-600" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-slate-900 group-hover:text-blue-900">{suggestion.text}</p>
                      </div>
                      <ChevronDown className="h-4 w-4 text-slate-300 transition-transform group-hover:-rotate-90 group-hover:text-blue-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    'flex gap-4 animate-fadeIn',
                    message.role === 'user' ? 'flex-row-reverse' : 'flex-row',
                  )}
                >
                  {message.role === 'assistant' && (
                    <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      'flex-1 max-w-2xl',
                      message.role === 'user' ? 'flex justify-end' : 'flex justify-start',
                    )}
                  >
                    <div>
                      <div
                        className={cn(
                          'break-words rounded-2xl px-4 py-3',
                          message.role === 'user'
                            ? 'rounded-br-none bg-nova-blue text-white'
                            : 'rounded-bl-none border border-slate-200 bg-slate-100 text-slate-900',
                        )}
                      >
                        {renderMessageText(message)}

                        {message.attachments.length > 0 && (
                          <div className="mt-3 space-y-2">
                            {message.attachments.map((attachment) => (
                              <AttachmentTile
                                key={attachment.id}
                                attachment={attachment}
                                isUser={message.role === 'user'}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex items-center gap-1">
                        {message.role === 'assistant' && (
                          <button
                            onClick={() => handleCopyMessage(message.content)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            title="Copy message"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-shrink-0 items-end pb-1">
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3 w-3" />
                      {message.timestamp.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 text-white">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="max-w-2xl flex-1">
                    <div className="rounded-2xl rounded-bl-none border border-slate-200 bg-slate-100 px-4 py-3 text-slate-900">
                      <div className="flex items-center gap-2">
                        <Loader className="h-4 w-4 animate-spin" />
                        <span className="text-sm">Generating response...</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <div className="flex-shrink-0 border-t border-slate-200 bg-white px-4 py-4 sm:px-6">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="hidden"
            onChange={(event) => {
              handleAttachmentFiles(event.target.files);
              event.target.value = '';
            }}
          />

          {selectedFiles.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {selectedFiles.map((file) => (
                <div key={`${file.name}-${file.size}-${file.lastModified}`} className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                  {file.type.startsWith('image/') ? <ImageIcon className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                  <span className="max-w-[220px] truncate">{file.name}</span>
                  <span className="text-slate-400">{formatFileSize(file.size)}</span>
                  <button
                    type="button"
                    onClick={() => removeSelectedFile(file)}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200"
                    aria-label="Remove selected file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendMessage();
              }}
              className="flex flex-1 gap-3"
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isBootstrapping}
                className="flex h-[46px] w-[46px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                title="Attach files"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={isEmpty ? 'Ask anything or attach files...' : 'Message NovaAxis AI...'}
                disabled={isLoading || isBootstrapping}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm placeholder-slate-500 transition-all focus:border-nova-blue focus:outline-none focus:ring-1 focus:ring-nova-blue disabled:cursor-not-allowed disabled:opacity-50"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  className="flex items-center justify-center rounded-lg bg-rose-600 px-4 py-3 font-medium text-white transition-all hover:bg-rose-700"
                  title="Stop generation"
                >
                  <Square className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={(!input.trim() && selectedFiles.length === 0) || isLoading || isBootstrapping}
                  className={cn(
                    'flex items-center justify-center rounded-lg px-4 py-3 font-medium transition-all',
                    (input.trim() || selectedFiles.length > 0) && !isLoading && !isBootstrapping
                      ? 'bg-nova-blue text-white hover:bg-blue-700 hover:shadow-lg active:scale-95'
                      : 'cursor-not-allowed bg-slate-100 text-slate-400',
                  )}
                >
                  {isLoading ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              )}
            </form>
          </div>

          <p className="mt-3 text-center text-xs text-slate-500">
            NovaAxis AI can make mistakes. Verify important details before business decisions.
          </p>
        </div>
      </div>
    </div>
  );
}

