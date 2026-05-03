import {
  getS3Config,
  getS3MissingConfig,
} from '@/lib/whatsapp/persistence-env';
import {
  buildPhoneScopedMediaKey,
  getPresignedMediaUrl,
  uploadBufferToS3,
} from '@/lib/whatsapp/s3';

import type { ImageEditorFormatId } from './image-editor-types';

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  maxRetries: number,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= maxRetries) {
        break;
      }

      await sleep(250 * (attempt + 1));
    }
  }

  throw lastError;
}

export function createAbortSignal(timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort('Timed out while calling external provider.');
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timeout),
  };
}

export function inferMimeTypeFromFormat(format: ImageEditorFormatId) {
  if (format === 'jpg') {
    return 'image/jpeg';
  }

  if (format === 'png') {
    return 'image/png';
  }

  return 'application/pdf';
}

export async function fetchImageBuffer(imageUrl: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const response = await fetch(imageUrl, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch source image: ${response.status} ${response.statusText}`);
  }

  const contentTypeHeader = response.headers.get('content-type') ?? '';
  const contentType = contentTypeHeader.split(';')[0]?.trim().toLowerCase() ?? '';

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (contentType.startsWith('image/')) {
    return {
      buffer,
      mimeType: contentType || 'image/png',
    };
  }

  // Some proxy/CDN responses return generic content types while still returning
  // a valid image byte stream. Detect common image signatures and allow them.
  if (buffer.length >= 8) {
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (isPng) {
      return {
        buffer,
        mimeType: 'image/png',
      };
    }
  }

  if (buffer.length >= 3) {
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (isJpeg) {
      return {
        buffer,
        mimeType: 'image/jpeg',
      };
    }
  }

  if (buffer.length >= 12) {
    const riff = buffer.toString('ascii', 0, 4);
    const webp = buffer.toString('ascii', 8, 12);
    if (riff === 'RIFF' && webp === 'WEBP') {
      return {
        buffer,
        mimeType: 'image/webp',
      };
    }
  }

  throw new Error('Unsupported source media type for image editor.');

  return {
    buffer,
    mimeType: contentType || 'image/png',
  };
}

export async function uploadEditorBinaryToS3(options: {
  assetId: string;
  versionIndex: number;
  binary: Buffer;
  mimeType: string;
  originalS3Key?: string | null;
  sourcePhoneE164?: string | null;
}) {
  if (getS3MissingConfig().length > 0) {
    throw new Error('S3 persistence is not configured for image editor storage.');
  }

  const ext =
    options.mimeType === 'image/jpeg'
      ? 'jpg'
      : options.mimeType === 'image/png'
        ? 'png'
        : options.mimeType === 'application/pdf'
          ? 'pdf'
          : 'bin';

  const sourceKey = typeof options.originalS3Key === 'string' ? options.originalS3Key.trim() : '';
  let s3Key = '';

  if (sourceKey) {
    const slashIndex = sourceKey.lastIndexOf('/');
    const directory = slashIndex >= 0 ? sourceKey.slice(0, slashIndex + 1) : '';
    const fileName = slashIndex >= 0 ? sourceKey.slice(slashIndex + 1) : sourceKey;
    const baseName = fileName.replace(/\.[^./]+$/, '') || options.assetId;
    s3Key = `${directory}${baseName}__edited_v${options.versionIndex}.${ext}`;
  } else {
    s3Key = buildPhoneScopedMediaKey({
      phone: options.sourcePhoneE164?.trim() || 'unknown',
      direction: 'inbound',
      messageType: 'image',
      fileName: `${options.assetId}__edited_v${options.versionIndex}.${ext}`,
      mimeType: options.mimeType,
    });
  }

  const uploaded = await uploadBufferToS3({
    key: s3Key,
    body: options.binary,
    contentType: options.mimeType,
  });

  return {
    bucket: uploaded.bucket,
    key: uploaded.key,
  };
}

export async function resolveEditorVersionUrls(options: {
  bucket: string;
  key: string;
  mimeType: string;
  fileName: string;
}) {
  const configuredBucket = getS3Config().bucket;
  if (options.bucket !== configuredBucket) {
    throw new Error('Image editor asset bucket mismatch.');
  }

  const [viewUrl, downloadUrl] = await Promise.all([
    getPresignedMediaUrl(options.key, {
      contentType: options.mimeType,
      fileName: options.fileName,
    }),
    getPresignedMediaUrl(options.key, {
      download: true,
      contentType: options.mimeType,
      fileName: options.fileName,
    }),
  ]);

  return {
    viewUrl,
    downloadUrl,
  };
}

export async function runWithRetries<T>(
  operation: () => Promise<T>,
  retries: number,
) {
  return retryWithBackoff(operation, retries);
}

