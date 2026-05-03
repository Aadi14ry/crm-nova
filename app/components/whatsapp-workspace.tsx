'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  FileText,
  Forward as ForwardIcon,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  Mic,
  Plus,
  Save,
  Search,
  Send,
  Video,
  X,
} from 'lucide-react';

import type { WhatsAppConversationSummary, WhatsAppStoredMessage } from '@/lib/whatsapp/types';

type MessageTickState = 'single' | 'double' | 'doubleRead' | 'failed' | null;

function formatRelativeTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);

  if (diffInMinutes < 1) return 'now';
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
  return date.toLocaleDateString();
}

function formatMessageTime(iso: string) {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function normalizePhoneClient(input: string) {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Phone number is required.');
  }

  const withPlusPrefix = trimmed.startsWith('00') ? `+${trimmed.slice(2)}` : trimmed;
  const sanitized = withPlusPrefix.replace(/[^\d+]/g, '');
  const normalized = sanitized.startsWith('+') ? sanitized : `+${sanitized}`;

  if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
    throw new Error('Use valid E.164 format, e.g. +97798XXXXXXXX.');
  }

  return normalized;
}

const MAX_UPLOAD_SIZE = 64 * 1024 * 1024;

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'U';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 1).toUpperCase();
  }
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
}

function getMessageTypeLabel(message: WhatsAppStoredMessage) {
  if (message.type === 'image') return 'Image';
  if (message.type === 'document') return message.fileName || 'Document';
  if (message.type === 'audio') return 'Audio';
  if (message.type === 'video') return 'Video';
  if (message.type === 'sticker') return 'Sticker';
  if (message.type === 'contacts') return 'Contact';
  if (message.type === 'location') return 'Location';
  return 'Message';
}

function imageUrlFromMessage(message: WhatsAppStoredMessage) {
  if (message.type !== 'image') {
    return null;
  }

  if (typeof message.mediaUrl === 'string' && message.mediaUrl.trim()) {
    return message.mediaUrl;
  }

  const metadata = message.metadata as Record<string, unknown> | undefined;
  const candidates: unknown[] = [
    metadata?.imageUrl,
    metadata?.url,
    metadata?.mediaUrl,
    (metadata?.image as Record<string, unknown> | undefined)?.url,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  return null;
}

function extractFileSizeFromMessage(message: WhatsAppStoredMessage) {
  const metadata = message.metadata as Record<string, unknown> | undefined;
  const candidates: unknown[] = [
    metadata?.fileSizeBytes,
    metadata?.file_size_bytes,
    metadata?.fileSize,
    metadata?.size,
    (metadata?.media as Record<string, unknown> | undefined)?.fileSizeBytes,
    (metadata?.media as Record<string, unknown> | undefined)?.size,
  ];

  for (const candidate of candidates) {
    const numeric = typeof candidate === 'number' ? candidate : typeof candidate === 'string' ? Number(candidate) : NaN;
    if (Number.isFinite(numeric) && numeric >= 0) {
      return Math.floor(numeric);
    }
  }

  return undefined;
}

function getForwardCaption(message: WhatsAppStoredMessage) {
  const text = message.text.trim();
  if (!text) {
    return undefined;
  }

  if (/^\[(image|document|audio|video|sticker|contact card.*|location.*|unsupported.*)\]$/i.test(text)) {
    return undefined;
  }

  return text;
}

function canForwardMessage(message: WhatsAppStoredMessage) {
  if (message.type === 'text') {
    return true;
  }

  if (message.type === 'image' || message.type === 'document' || message.type === 'audio' || message.type === 'video' || message.type === 'sticker') {
    return Boolean(message.mediaId);
  }

  return false;
}

function getMessageTickState(message: WhatsAppStoredMessage): MessageTickState {
  if (message.direction !== 'outbound') {
    return null;
  }

  if (message.status === 'failed') {
    return 'failed';
  }

  if (message.status === 'read') {
    return 'doubleRead';
  }

  if (message.status === 'delivered') {
    return 'double';
  }

  if (message.status === 'sent' || message.status === 'queued') {
    return 'single';
  }

  return null;
}

interface StatusResponse {
  configured: boolean;
  missing: string[];
  defaultTarget?: string | null;
}

interface ConversationsResponse {
  conversations: WhatsAppConversationSummary[];
}

interface ConversationMessagesResponse {
  messages: WhatsAppStoredMessage[];
}

function areMessagesEquivalent(current: WhatsAppStoredMessage[], next: WhatsAppStoredMessage[]) {
  if (current.length !== next.length) {
    return false;
  }

  for (let index = 0; index < current.length; index += 1) {
    const currentMessage = current[index];
    const nextMessage = next[index];

    if (
      currentMessage.id !== nextMessage.id
      || currentMessage.status !== nextMessage.status
      || currentMessage.timestamp !== nextMessage.timestamp
      || currentMessage.text !== nextMessage.text
      || currentMessage.type !== nextMessage.type
      || currentMessage.direction !== nextMessage.direction
      || currentMessage.mediaUrl !== nextMessage.mediaUrl
      || currentMessage.mediaViewUrl !== nextMessage.mediaViewUrl
      || currentMessage.mediaDownloadUrl !== nextMessage.mediaDownloadUrl
      || currentMessage.error !== nextMessage.error
    ) {
      return false;
    }
  }

  return true;
}

export function WhatsAppWorkspace() {
  const [searchQuery, setSearchQuery] = useState('');
  const [newChatPhone, setNewChatPhone] = useState('');
  const [activePhone, setActivePhone] = useState('');
  const [defaultTargetNumber, setDefaultTargetNumber] = useState<string | null>(null);

  const [conversations, setConversations] = useState<WhatsAppConversationSummary[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WhatsAppStoredMessage[]>([]);

  const [inputValue, setInputValue] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileKind, setSelectedFileKind] = useState<'image' | 'document' | 'audio' | 'video' | null>(null);
  const [selectedImagePreviewUrl, setSelectedImagePreviewUrl] = useState<string | null>(null);

  const [statusConfigured, setStatusConfigured] = useState(false);
  const [missingConfig, setMissingConfig] = useState<string[]>([]);

  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isForwardingMessageId, setIsForwardingMessageId] = useState<string | null>(null);
  const [brokenImageMessageIds, setBrokenImageMessageIds] = useState<Record<string, true>>({});

  const SELECTED_CONVERSATION_KEY = 'whatsapp:selectedConversationId';
  const AVATAR_REFRESH_LAST_SYNC_KEY = 'whatsapp:avatarRefreshLastSyncMs';
  const AVATAR_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isInitialMessagesLoadRef = useRef(true);
  const pendingScrollToBottomRef = useRef(false);
  const delayedBottomScrollTimeoutRef = useRef<number | null>(null);
  const hasInitializedSelectionPersistenceRef = useRef(false);
  const selectedConversationIdRef = useRef<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const selectedConversation = useMemo(() => {
    return conversations.find((conversation) => conversation.id === selectedConversationId) ?? null;
  }, [conversations, selectedConversationId]);

  const filteredConversations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return conversations;
    }

    return conversations.filter((conversation) => {
      return (
        conversation.name.toLowerCase().includes(query)
        || conversation.phone.toLowerCase().includes(query)
      );
    });
  }, [conversations, searchQuery]);

  const unreadTotal = useMemo(() => {
    return conversations.reduce((sum, conversation) => sum + conversation.unreadCount, 0);
  }, [conversations]);

  const targetPhone = selectedConversation?.phone || activePhone;

  const shouldRefreshAvatars = () => {
    if (typeof window === 'undefined') {
      return false;
    }

    const storedTimestamp = window.localStorage.getItem(AVATAR_REFRESH_LAST_SYNC_KEY);
    if (!storedTimestamp) {
      return true;
    }

    const lastSyncTime = Number(storedTimestamp);
    if (!Number.isFinite(lastSyncTime)) {
      return true;
    }

    return Date.now() - lastSyncTime >= AVATAR_REFRESH_INTERVAL_MS;
  };

  const markAvatarRefreshComplete = () => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(AVATAR_REFRESH_LAST_SYNC_KEY, String(Date.now()));
  };

  const scrollMessagesToBottom = (behavior: ScrollBehavior = 'auto') => {
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior });
    }

    messagesEndRef.current?.scrollIntoView({ behavior, block: 'end' });
  };

  const queueBottomLock = () => {
    scrollMessagesToBottom('auto');

    if (delayedBottomScrollTimeoutRef.current !== null) {
      window.clearTimeout(delayedBottomScrollTimeoutRef.current);
    }

    delayedBottomScrollTimeoutRef.current = window.setTimeout(() => {
      scrollMessagesToBottom('auto');
      delayedBottomScrollTimeoutRef.current = null;
    }, 220);
  };

  const shouldAutoScrollMessages = () => {
    const container = messagesContainerRef.current;
    if (!container) {
      return true;
    }

    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    return distanceFromBottom <= 120;
  };

  useEffect(() => {
    return () => {
      if (delayedBottomScrollTimeoutRef.current !== null) {
        window.clearTimeout(delayedBottomScrollTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (pendingScrollToBottomRef.current) {
      queueBottomLock();
      pendingScrollToBottomRef.current = false;
      return;
    }

    if (isInitialMessagesLoadRef.current) {
      queueBottomLock();
      isInitialMessagesLoadRef.current = false;
      return;
    }

    if (shouldAutoScrollMessages()) {
      scrollMessagesToBottom('smooth');
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      if (selectedImagePreviewUrl) {
        URL.revokeObjectURL(selectedImagePreviewUrl);
      }
    };
  }, [selectedImagePreviewUrl]);

  const loadStatus = async () => {
    try {
      const response = await fetch('/api/whatsapp/status', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Failed to load status.');
      }

      const data = (await response.json()) as StatusResponse;
      setStatusConfigured(Boolean(data.configured));
      setMissingConfig(Array.isArray(data.missing) ? data.missing : []);
      setDefaultTargetNumber(typeof data.defaultTarget === 'string' ? data.defaultTarget : null);

      if (!activePhone && data.defaultTarget) {
        setActivePhone(data.defaultTarget);
      }
    } catch {
      setStatusConfigured(false);
      setMissingConfig(['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'META_APP_SECRET']);
      setDefaultTargetNumber(null);
    }
  };

  const loadConversations = async (options?: { refreshProfiles?: boolean }) => {
    const refreshProfiles = Boolean(options?.refreshProfiles);
    setIsLoadingConversations(true);
    try {
      const refreshProfilesQuery = refreshProfiles ? '&refreshProfiles=true' : '';
      const response = await fetch(`/api/whatsapp/conversations?ts=${Date.now()}${refreshProfilesQuery}`, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Failed to load conversations.');
      }

      const data = (await response.json()) as ConversationsResponse;
      const nextConversations = Array.isArray(data.conversations) ? data.conversations : [];
      setConversations(nextConversations);

      setSelectedConversationId((currentId) => {
        if (!currentId) {
          if (typeof window !== 'undefined') {
            const persistedId = window.localStorage.getItem(SELECTED_CONVERSATION_KEY);
            if (persistedId && nextConversations.some((conversation) => conversation.id === persistedId)) {
              return persistedId;
            }
          }
          return currentId;
        }

        const stillExists = nextConversations.some((conversation) => conversation.id === currentId);
        return stillExists ? currentId : null;
      });

      if (refreshProfiles) {
        markAvatarRefreshComplete();
      }

      return nextConversations;
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Failed to load conversations.';
      setError(message);
      return [] as WhatsAppConversationSummary[];
    } finally {
      setIsLoadingConversations(false);
    }
  };

  const loadMessages = async (conversationId: string) => {
    setIsLoadingMessages(true);
    try {
      const response = await fetch(`/api/whatsapp/conversations/${conversationId}/messages`, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Failed to load messages.');
      }

      const data = (await response.json()) as ConversationMessagesResponse;
      const nextMessages = Array.isArray(data.messages)
        ? [...data.messages].sort((a, b) => {
          const timeDelta = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
          return timeDelta !== 0 ? timeDelta : a.id.localeCompare(b.id);
        })
        : [];

      setMessages((currentMessages) => (areMessagesEquivalent(currentMessages, nextMessages) ? currentMessages : nextMessages));
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Failed to load messages.';
      setError(message);
    } finally {
      setIsLoadingMessages(false);
    }
  };

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (!hasInitializedSelectionPersistenceRef.current) {
      hasInitializedSelectionPersistenceRef.current = true;
      return;
    }

    if (selectedConversationId) {
      window.localStorage.setItem(SELECTED_CONVERSATION_KEY, selectedConversationId);
      return;
    }

    window.localStorage.removeItem(SELECTED_CONVERSATION_KEY);
  }, [selectedConversationId]);

  useEffect(() => {
    void loadStatus();
    void loadConversations({ refreshProfiles: shouldRefreshAvatars() });

    const poll = window.setInterval(() => {
      void loadConversations();
      const activeConversationId = selectedConversationIdRef.current;
      if (activeConversationId) {
        void loadMessages(activeConversationId);
      }
    }, 7000);

    return () => {
      window.clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }

    isInitialMessagesLoadRef.current = true;
    pendingScrollToBottomRef.current = true;
    setMessages([]);
    void loadMessages(selectedConversationId);
  }, [selectedConversationId]);

  const handleMessageImageLoad = () => {
    if (pendingScrollToBottomRef.current || isInitialMessagesLoadRef.current || shouldAutoScrollMessages()) {
      queueBottomLock();
    }
  };

  const clearSelectedFile = () => {
    if (selectedImagePreviewUrl) {
      URL.revokeObjectURL(selectedImagePreviewUrl);
    }

    setSelectedFile(null);
    setSelectedFileKind(null);
    setSelectedImagePreviewUrl(null);
  };

  const handleAttachmentFile = (kind: 'image' | 'document' | 'audio' | 'video', file: File | null) => {
    if (!file) {
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE) {
      setError(`${kind} is too large. Max ${(MAX_UPLOAD_SIZE / (1024 * 1024)).toFixed(0)} MB.`);
      return;
    }

    setSelectedFile(file);
    setSelectedFileKind(kind);
    setError(null);

    if (kind === 'image') {
      const reader = new FileReader();
      reader.onload = (event) => {
        const url = event.target?.result as string | undefined;
        if (url) {
          setSelectedImagePreviewUrl(url);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const buildForwardPayload = (message: WhatsAppStoredMessage, to: string) => {
    const caption = getForwardCaption(message);

    if (message.type === 'text') {
      const outgoingText = message.text.trim();
      if (!outgoingText) {
        throw new Error('Cannot forward an empty text message.');
      }

      return {
        to,
        type: 'text' as const,
        text: outgoingText,
      };
    }

    if (!message.mediaId) {
      throw new Error('This media message cannot be forwarded because mediaId is missing.');
    }

    if (message.type === 'image') {
      return {
        to,
        type: 'image' as const,
        mediaId: message.mediaId,
        caption,
      };
    }

    if (message.type === 'document') {
      return {
        to,
        type: 'document' as const,
        mediaId: message.mediaId,
        caption,
      };
    }

    if (message.type === 'audio') {
      return {
        to,
        type: 'audio' as const,
        mediaId: message.mediaId,
      };
    }

    if (message.type === 'video') {
      return {
        to,
        type: 'video' as const,
        mediaId: message.mediaId,
        caption,
      };
    }

    if (message.type === 'sticker') {
      return {
        to,
        type: 'sticker' as const,
        mediaId: message.mediaId,
      };
    }

    throw new Error('Forward for this message type is not supported yet.');
  };

  const handleForwardMessage = async (message: WhatsAppStoredMessage) => {
    setError(null);

    if (!statusConfigured) {
      setError('WhatsApp API is not configured yet. Add required environment variables first.');
      return;
    }

    if (!canForwardMessage(message)) {
      setError('This message type cannot be forwarded from dashboard right now.');
      return;
    }

    let to = '';
    try {
      to = normalizePhoneClient(targetPhone);
    } catch (phoneError) {
      const msg = phoneError instanceof Error ? phoneError.message : 'Invalid target phone.';
      setError(msg);
      return;
    }

    setIsForwardingMessageId(message.id);
    try {
      const payload = buildForwardPayload(message, to);

      const response = await fetch('/api/whatsapp/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || 'Failed to forward message.');
      }

      setInputValue('');
      clearSelectedFile();

      const refreshedConversations = await loadConversations();
      const createdOrUpdatedConversation = refreshedConversations.find((conversation) => conversation.phone === to);

      if (createdOrUpdatedConversation?.id) {
        setSelectedConversationId(createdOrUpdatedConversation.id);
        await loadMessages(createdOrUpdatedConversation.id);
      }
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : 'Failed to forward message.';
      setError(message);
    } finally {
      setIsForwardingMessageId(null);
    }
  };

  const handleSendMessage = async () => {
    setError(null);

    if (!statusConfigured) {
      setError('WhatsApp API is not configured yet. Add required environment variables first.');
      return;
    }

    if (!selectedConversation && !newChatPhone.trim()) {
      setError('Select a conversation or enter a phone number.');
      return;
    }

    let to = '';
    try {
      to = selectedConversation?.phone || normalizePhoneClient(newChatPhone);
    } catch (phoneError) {
      const msg = phoneError instanceof Error ? phoneError.message : 'Invalid phone number.';
      setError(msg);
      return;
    }

    if (!selectedFile && !inputValue.trim()) {
      return;
    }

    setIsSending(true);

    try {
      let payload: Record<string, unknown>;

      if (selectedFile && selectedFileKind) {
        if (selectedFileKind === 'image') {
          const buffer = await selectedFile.arrayBuffer();
          const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));

          const uploadResponse = await fetch('/api/whatsapp/media', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              mimeType: selectedFile.type,
              data: base64,
            }),
          });

          if (!uploadResponse.ok) {
            throw new Error('Failed to upload image.');
          }

          const uploadResult = (await uploadResponse.json()) as { id?: string };
          const mediaId = uploadResult.id;

          if (!mediaId) {
            throw new Error('Server did not return media ID.');
          }

          payload = {
            to,
            type: 'image',
            mediaId,
            caption: inputValue.trim() || undefined,
          };
        } else if (selectedFileKind === 'document') {
          const buffer = await selectedFile.arrayBuffer();
          const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));

          const uploadResponse = await fetch('/api/whatsapp/media', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              mimeType: selectedFile.type,
              data: base64,
              fileName: selectedFile.name,
            }),
          });

          if (!uploadResponse.ok) {
            throw new Error('Failed to upload document.');
          }

          const uploadResult = (await uploadResponse.json()) as { id?: string };
          const mediaId = uploadResult.id;

          if (!mediaId) {
            throw new Error('Server did not return media ID.');
          }

          payload = {
            to,
            type: 'document',
            mediaId,
            caption: inputValue.trim() || undefined,
            fileName: selectedFile.name,
          };
        } else if (selectedFileKind === 'audio') {
          const buffer = await selectedFile.arrayBuffer();
          const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));

          const uploadResponse = await fetch('/api/whatsapp/media', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              mimeType: selectedFile.type,
              data: base64,
            }),
          });

          if (!uploadResponse.ok) {
            throw new Error('Failed to upload audio.');
          }

          const uploadResult = (await uploadResponse.json()) as { id?: string };
          const mediaId = uploadResult.id;

          if (!mediaId) {
            throw new Error('Server did not return media ID.');
          }

          payload = {
            to,
            type: 'audio',
            mediaId,
          };
        } else if (selectedFileKind === 'video') {
          const buffer = await selectedFile.arrayBuffer();
          const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));

          const uploadResponse = await fetch('/api/whatsapp/media', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              mimeType: selectedFile.type,
              data: base64,
            }),
          });

          if (!uploadResponse.ok) {
            throw new Error('Failed to upload video.');
          }

          const uploadResult = (await uploadResponse.json()) as { id?: string };
          const mediaId = uploadResult.id;

          if (!mediaId) {
            throw new Error('Server did not return media ID.');
          }

          payload = {
            to,
            type: 'video',
            mediaId,
            caption: inputValue.trim() || undefined,
          };
        } else {
          throw new Error('Unknown file kind.');
        }
      } else if (inputValue.trim()) {
        payload = {
          to,
          type: 'text',
          text: inputValue.trim(),
        };
      } else {
        throw new Error('Message content is required.');
      }

      const response = await fetch('/api/whatsapp/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || 'Failed to send message.');
      }

      setInputValue('');
      clearSelectedFile();

      const refreshedConversations = await loadConversations();
      const createdOrUpdatedConversation = refreshedConversations.find((conversation) => conversation.phone === to);

      if (createdOrUpdatedConversation?.id) {
        if (!selectedConversationId) {
          setSelectedConversationId(createdOrUpdatedConversation.id);
        }
        await loadMessages(createdOrUpdatedConversation.id);
      }
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : 'Failed to send message.';
      setError(message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full gap-0 overflow-hidden bg-white">
      {/* Conversations sidebar */}
      <div className="hidden h-full min-h-0 w-80 flex-col border-r border-gray-200 bg-white md:flex">
        {/* Fixed Header */}
        <div className="z-10 flex-shrink-0 space-y-3 border-b border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-900">Chats</h1>
            {unreadTotal > 0 && (
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-green-500 text-xs font-bold text-white">
                {unreadTotal}
              </span>
            )}
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pl-10 pr-4 text-sm transition focus:border-green-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500/20"
            />
          </div>
        </div>

        {/* Fixed Error message */}
        {error && (
          <div className="z-10 flex-shrink-0 border-b border-red-200 bg-red-50 px-4 py-3 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 flex-shrink-0 text-red-600" />
              <div>
                <p className="text-sm font-medium text-red-900">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Conversations list */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth">
          {isLoadingConversations && conversations.length === 0 ? (
            <div className="flex items-center justify-center p-4 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : filteredConversations.length > 0 ? (
            filteredConversations.map((conversation) => {
              const isSelected = conversation.id === selectedConversationId;
              return (
                <button
                  key={conversation.id}
                  onClick={() => setSelectedConversationId(conversation.id)}
                  className={`w-full border-b border-gray-100 px-3 py-2.5 text-left transition-colors duration-200 ${
                    isSelected 
                      ? 'bg-green-50 border-b-green-100' 
                      : 'hover:bg-gray-50 active:bg-gray-100'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      {conversation.avatarUrl ? (
                        <img
                          src={conversation.avatarUrl}
                          alt={conversation.name}
                          className="h-12 w-12 rounded-full object-cover ring-2 ring-transparent transition-all"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-green-100 to-green-200 transition-all">
                          <span className="text-sm font-semibold text-green-700">{getInitials(conversation.name)}</span>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="truncate font-medium text-gray-900">{conversation.name}</h3>
                        <span className="flex-shrink-0 text-xs text-gray-400">{formatRelativeTime(conversation.lastMessageAt)}</span>
                      </div>
                      <p className="truncate text-sm text-gray-600">{conversation.lastMessagePreview}</p>
                      <p className="truncate text-xs text-gray-400">{conversation.phone}</p>
                    </div>
                    {conversation.unreadCount > 0 && (
                      <div className="flex-shrink-0">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-green-500 text-xs font-bold text-white shadow-md">
                          {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="flex h-full items-center justify-center text-gray-500">
              <div className="text-center">
                <p className="text-sm font-medium">No conversations found</p>
                <p className="text-xs text-gray-400 mt-1">Start a new conversation to begin</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        {selectedConversation ? (
          <>
            {/* Chat header */}
            <div className="z-20 flex flex-shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 py-4 sm:px-6">
              <div className="mr-2 md:hidden">
                <button
                  onClick={() => setSelectedConversationId(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-gray-600 transition hover:bg-gray-100"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-3">
                {selectedConversation.avatarUrl ? (
                  <img
                    src={selectedConversation.avatarUrl}
                    alt={selectedConversation.name}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-100">
                    <span className="text-xs font-semibold text-green-700">{getInitials(selectedConversation.name)}</span>
                  </div>
                )}
                <div>
                  <h2 className="font-semibold text-gray-900">{selectedConversation.name}</h2>
                  <p className="text-xs text-gray-500">{selectedConversation.phone}</p>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={messagesContainerRef}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-gray-50 p-6"
            >
              {isLoadingMessages && messages.length === 0 ? (
                <div className="flex items-center justify-center text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : messages.length > 0 ? (
                messages.map((message) => {
                  const isOutbound = message.direction === 'outbound';
                  const imageUrl = imageUrlFromMessage(message);
                  const isImageBroken = Boolean(brokenImageMessageIds[message.id]);
                  const caption = getForwardCaption(message);
                  const isImageMessage = message.type === 'image';
                  const tickState = getMessageTickState(message);

                  return (
                    <div key={message.id} className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={isImageMessage
                          ? `max-w-[360px] overflow-hidden border ${
                            isOutbound
                              ? 'rounded-2xl rounded-br-md border-green-400/70 bg-emerald-500/20 text-white'
                              : 'rounded-2xl rounded-bl-md border-gray-300 bg-white text-gray-900'
                          }`
                          : `max-w-sm rounded-lg px-4 py-2 ${
                            isOutbound
                              ? 'rounded-br-none bg-green-500 text-white'
                              : 'rounded-bl-none border border-gray-200 bg-white text-gray-900'
                          }`
                        }
                      >
                        {!isImageMessage && message.type !== 'text' && (
                          <p className={`mb-1 flex items-center gap-1 text-xs ${isOutbound ? 'text-green-100' : 'text-gray-500'}`}>
                            {(message.type === 'image' || message.type === 'sticker') && <ImageIcon className="h-3.5 w-3.5" />}
                            {message.type === 'document' && <FileText className="h-3.5 w-3.5" />}
                            {message.type === 'audio' && <Mic className="h-3.5 w-3.5" />}
                            {message.type === 'video' && <Video className="h-3.5 w-3.5" />}
                            {getMessageTypeLabel(message)}
                          </p>
                        )}

                        {isImageMessage ? (
                          <>
                            {imageUrl && !isImageBroken ? (
                              <div className="relative">
                                <img
                                  src={imageUrl}
                                  alt="Image message"
                                  onLoad={handleMessageImageLoad}
                                  onError={() => {
                                    setBrokenImageMessageIds((prev) => ({ ...prev, [message.id]: true }));
                                  }}
                                  className="block max-h-[360px] w-full object-cover"
                                />

                                <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-black/45 px-1.5 py-0.5 backdrop-blur-[1px]">
                                  <span className="text-[11px] leading-none text-white">{formatMessageTime(message.timestamp)}</span>
                                  {isOutbound && tickState === 'single' && <Check className="h-3.5 w-3.5 text-white/90" />}
                                  {isOutbound && tickState === 'double' && <CheckCheck className="h-3.5 w-3.5 text-white/90" />}
                                  {isOutbound && tickState === 'doubleRead' && <CheckCheck className="h-3.5 w-3.5 text-emerald-300" />}
                                  {isOutbound && tickState === 'failed' && <p className="text-[10px] font-semibold text-red-300">!</p>}
                                </div>
                              </div>
                            ) : (
                              <div className={`flex items-center gap-2 px-3 py-3 text-xs ${isOutbound ? 'text-green-100' : 'text-gray-600'}`}>
                                <ImageOff className="h-3.5 w-3.5" />
                                <span>Image preview unavailable</span>
                              </div>
                            )}

                            {caption && (
                              <p className={`break-words px-3 py-2 text-sm ${isOutbound ? 'text-white' : 'text-gray-900'}`}>
                                {caption}
                              </p>
                            )}
                          </>
                        ) : (
                          <>
                            <p className="break-words text-sm">{message.text}</p>

                            <div className="mt-1 flex items-center justify-end gap-2">
                              <p className={`text-xs ${isOutbound ? 'text-green-100' : 'text-gray-500'}`}>
                                {formatMessageTime(message.timestamp)}
                              </p>
                              {isOutbound && tickState === 'single' && <Check className="h-3.5 w-3.5 text-green-100" />}
                              {isOutbound && tickState === 'double' && <CheckCheck className="h-3.5 w-3.5 text-green-100" />}
                              {isOutbound && tickState === 'doubleRead' && <CheckCheck className="h-3.5 w-3.5 text-emerald-300" />}
                              {isOutbound && tickState === 'failed' && <p className="text-[10px] font-semibold text-red-200">!</p>}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="flex h-full items-center justify-center">
                  <p className="text-sm text-gray-500">No messages yet</p>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Message input */}
            <div className="border-t border-gray-200 bg-white p-4">
              {selectedFile && (
                <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-2">
                  {selectedFileKind === 'image' && selectedImagePreviewUrl ? (
                    <img src={selectedImagePreviewUrl} alt="Preview" className="mb-2 max-h-32 rounded-lg" />
                  ) : (
                    <div className="mb-2 flex items-center gap-2 text-xs text-gray-700">
                      <FileText className="h-4 w-4" />
                      <span>{selectedFile.name}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-600">{(selectedFile.size / 1024).toFixed(1)} KB</span>
                    <button onClick={clearSelectedFile} className="text-xs text-red-600 hover:text-red-700">
                      Remove
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-end gap-2">
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100"
                  title="Attach image"
                >
                  <Plus className="h-5 w-5" />
                </button>

                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAttachmentFile('image', e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />

                <input
                  ref={documentInputRef}
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleAttachmentFile('document', e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />

                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAttachmentFile('audio', e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />

                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    handleAttachmentFile('video', e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />

                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder="Type a message..."
                  className="flex-1 rounded-full border border-gray-200 px-4 py-2 focus:border-green-500 focus:outline-none"
                />

                <button
                  onClick={handleSendMessage}
                  disabled={isSending || (!selectedFile && !inputValue.trim())}
                  className="rounded-full bg-green-500 p-2 text-white transition hover:bg-green-600 disabled:opacity-50"
                >
                  <Send className="h-5 w-5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full min-h-0 flex-1 flex-col md:hidden">
            <div className="z-10 flex-shrink-0 space-y-3 border-b border-gray-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-gray-900">Chats</h1>
                {unreadTotal > 0 && (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-green-500 text-xs font-bold text-white">
                    {unreadTotal}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search conversations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pl-10 pr-4 text-sm transition focus:border-green-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500/20"
                />
              </div>
            </div>

            {error && (
              <div className="z-10 flex-shrink-0 border-b border-red-200 bg-red-50 px-4 py-3 shadow-sm">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 flex-shrink-0 text-red-600" />
                  <div>
                    <p className="text-sm font-medium text-red-900">{error}</p>
                  </div>
                </div>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth">
              {isLoadingConversations && conversations.length === 0 ? (
                <div className="flex items-center justify-center p-4 text-gray-500">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : filteredConversations.length > 0 ? (
                filteredConversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    onClick={() => setSelectedConversationId(conversation.id)}
                    className="w-full border-b border-gray-100 px-3 py-2.5 text-left transition-colors duration-200 hover:bg-gray-50 active:bg-gray-100"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0">
                        {conversation.avatarUrl ? (
                          <img
                            src={conversation.avatarUrl}
                            alt={conversation.name}
                            className="h-12 w-12 rounded-full object-cover ring-2 ring-transparent transition-all"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-green-100 to-green-200 transition-all">
                            <span className="text-sm font-semibold text-green-700">{getInitials(conversation.name)}</span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="truncate font-medium text-gray-900">{conversation.name}</h3>
                          <span className="flex-shrink-0 text-xs text-gray-400">{formatRelativeTime(conversation.lastMessageAt)}</span>
                        </div>
                        <p className="truncate text-sm text-gray-600">{conversation.lastMessagePreview}</p>
                        <p className="truncate text-xs text-gray-400">{conversation.phone}</p>
                      </div>
                      {conversation.unreadCount > 0 && (
                        <div className="flex-shrink-0">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-green-500 text-xs font-bold text-white shadow-md">
                            {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                ))
              ) : (
                <div className="flex h-full items-center justify-center text-gray-500">
                  <div className="text-center">
                    <p className="text-sm font-medium">No conversations found</p>
                    <p className="mt-1 text-xs text-gray-400">Start a new conversation to begin</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
