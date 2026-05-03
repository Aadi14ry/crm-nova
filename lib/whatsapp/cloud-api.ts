import { getWhatsAppConfig } from './env';
import { normalizeToE164 } from './phone';
import type {
  OutboundSendMessageInput,
  WhatsAppMediaUploadResult,
  WhatsAppSendMessageResult,
} from './types';

interface GraphApiError {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

async function parseErrorResponse(response: Response) {
  let details: GraphApiError | null = null;
  try {
    details = (await response.json()) as GraphApiError;
  } catch {
    details = null;
  }

  const code = details?.error?.code ? ` code=${details.error.code}` : '';
  const subcode = details?.error?.error_subcode ? ` subcode=${details.error.error_subcode}` : '';
  const trace = details?.error?.fbtrace_id ? ` trace=${details.error.fbtrace_id}` : '';
  const message = details?.error?.message || response.statusText || 'Unknown Graph API error';

  if (details?.error?.code === 190 && details?.error?.error_subcode === 463) {
    return 'WhatsApp access token has expired. Generate a new permanent token in Meta and update WHATSAPP_ACCESS_TOKEN.';
  }

  if (details?.error?.code === 190) {
    return 'WhatsApp access token is invalid. Regenerate token in Meta and update WHATSAPP_ACCESS_TOKEN.';
  }

  return `WhatsApp Cloud API request failed: ${response.status} ${message}${code}${subcode}${trace}`;
}

function getMessagesUrl() {
  const { apiVersion, phoneNumberId } = getWhatsAppConfig();
  return `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
}

function getMediaUploadUrl() {
  const { apiVersion, phoneNumberId } = getWhatsAppConfig();
  return `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/media`;
}

function getMediaInfoUrl(mediaId: string) {
  const { apiVersion } = getWhatsAppConfig();
  return `https://graph.facebook.com/${apiVersion}/${mediaId}`;
}

function getProfilePhotoUrl(phoneE164: string) {
  const { apiVersion } = getWhatsAppConfig();
  const digits = phoneE164.replace(/\D/g, '');
  return `https://graph.facebook.com/${apiVersion}/${digits}?fields=profile_picture_url`;
}

function getRequestHeaders() {
  const { accessToken } = getWhatsAppConfig();
  return {
    Authorization: `Bearer ${accessToken}`,
  };
}

export async function sendWhatsAppMessage(input: OutboundSendMessageInput): Promise<WhatsAppSendMessageResult> {
  const to = normalizeToE164(input.to);

  let payload: Record<string, unknown>;

  if (input.type === 'text') {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: {
        body: input.text,
      },
    };
  } else if (input.type === 'image') {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'image',
      image: {
        id: input.mediaId,
        ...(input.caption ? { caption: input.caption } : {}),
      },
    };
  } else if (input.type === 'document') {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'document',
      document: {
        id: input.mediaId,
        ...(input.caption ? { caption: input.caption } : {}),
        ...(input.fileName ? { filename: input.fileName } : {}),
      },
    };
  } else if (input.type === 'audio') {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'audio',
      audio: {
        id: input.mediaId,
      },
    };
  } else {
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: input.type,
      [input.type]: {
        id: input.mediaId,
        ...(input.type === 'video' && 'caption' in input && input.caption ? { caption: input.caption } : {}),
      },
    };
  }

  const response = await fetch(getMessagesUrl(), {
    method: 'POST',
    headers: {
      ...getRequestHeaders(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as {
    messages?: Array<{ id: string }>;
  };

  const messageId = data.messages?.[0]?.id;
  if (!messageId) {
    throw new Error('WhatsApp send response did not include a message id.');
  }

  return {
    messageId,
    rawResponse: data,
  };
}

const SUPPORTED_UPLOAD_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
  'audio/mpeg',
  'audio/ogg',
  'audio/aac',
  'audio/mp4',
  'video/mp4',
  'video/3gpp',
  'image/webp',
]);

export function assertSupportedUploadType(mimeType: string) {
  if (!SUPPORTED_UPLOAD_TYPES.has(mimeType)) {
    throw new Error('Unsupported file type. Allowed: JPEG, JPG, PNG, WEBP, PDF, MP3/OGG/AAC/M4A, MP4/3GPP.');
  }
}

export interface WhatsAppMediaInfoResult {
  id: string;
  mime_type?: string;
  sha256?: string;
  file_size?: number;
  url?: string;
}

export async function getWhatsAppMediaInfo(mediaId: string): Promise<WhatsAppMediaInfoResult> {
  const response = await fetch(getMediaInfoUrl(mediaId), {
    method: 'GET',
    headers: {
      ...getRequestHeaders(),
    },
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as WhatsAppMediaInfoResult;
  if (!data.id) {
    throw new Error('WhatsApp media info response did not include media id.');
  }

  return data;
}

export async function downloadWhatsAppMedia(mediaUrl: string) {
  const response = await fetch(mediaUrl, {
    method: 'GET',
    headers: {
      ...getRequestHeaders(),
    },
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function getWhatsAppUserProfilePhotoUrl(phoneE164: string) {
  try {
    const response = await fetch(getProfilePhotoUrl(phoneE164), {
      method: 'GET',
      headers: {
        ...getRequestHeaders(),
      },
      redirect: 'follow',
    });

    const location = response.headers.get('location');
    if (location && /^https?:\/\//i.test(location)) {
      return location;
    }

    if (!response.ok) {
      return null;
    }

    const contentType = response.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const data = (await response.json()) as {
        profile_picture_url?: string;
        profile?: {
          picture?: {
            url?: string;
          };
          profile_picture_url?: string;
        };
      };

      const candidates = [
        data.profile_picture_url,
        data.profile?.profile_picture_url,
        data.profile?.picture?.url,
      ];

      for (const candidate of candidates) {
        if (typeof candidate === 'string' && /^https?:\/\//i.test(candidate.trim())) {
          return candidate.trim();
        }
      }
    }

    const finalUrl = response.url;
    if (finalUrl && /^https?:\/\//i.test(finalUrl) && !finalUrl.includes('graph.facebook.com')) {
      return finalUrl;
    }

    const text = await response.text();
    if (/^https?:\/\//i.test(text.trim())) {
      return text.trim();
    }

    return null;
  } catch {
    return null;
  }
}

export async function uploadWhatsAppMedia(file: File): Promise<WhatsAppMediaUploadResult> {
  assertSupportedUploadType(file.type);

  const formData = new FormData();
  formData.append('messaging_product', 'whatsapp');
  formData.append('file', file, file.name);

  const response = await fetch(getMediaUploadUrl(), {
    method: 'POST',
    headers: {
      ...getRequestHeaders(),
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = (await response.json()) as WhatsAppMediaUploadResult;
  if (!data.id) {
    throw new Error('WhatsApp media upload response did not include media id.');
  }

  return data;
}

