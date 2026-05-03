const MAX_ATTACHMENT_COUNT = 5;
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_DOCUMENT_SIZE_BYTES = 12 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_SIZE_BYTES = 30 * 1024 * 1024;

const SUPPORTED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

function normalizeFilename(name: string) {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'attachment';
  }

  return trimmed
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[<>:"|?*\\/]+/g, '_')
    .slice(0, 180);
}

export function isSupportedAttachmentMimeType(mimeType: string) {
  return SUPPORTED_MIME_TYPES.has(mimeType.toLowerCase());
}

function maxSizeForMimeType(mimeType: string) {
  if (mimeType.startsWith('image/')) {
    return MAX_IMAGE_SIZE_BYTES;
  }

  return MAX_DOCUMENT_SIZE_BYTES;
}

export function getAttachmentLimits() {
  return {
    maxAttachmentCount: MAX_ATTACHMENT_COUNT,
    maxImageSizeBytes: MAX_IMAGE_SIZE_BYTES,
    maxDocumentSizeBytes: MAX_DOCUMENT_SIZE_BYTES,
    maxTotalAttachmentSizeBytes: MAX_TOTAL_ATTACHMENT_SIZE_BYTES,
    supportedMimeTypes: Array.from(SUPPORTED_MIME_TYPES),
  };
}

export async function readRequestAttachments(formData: FormData) {
  const files = formData
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File);

  if (files.length > MAX_ATTACHMENT_COUNT) {
    throw new Error(`Too many files. Maximum ${MAX_ATTACHMENT_COUNT} attachments are allowed.`);
  }

  let totalSize = 0;
  const prepared: Array<{
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    data: Buffer;
    isImage: boolean;
  }> = [];

  for (const file of files) {
    const mimeType = (file.type || 'application/octet-stream').toLowerCase();

    if (!isSupportedAttachmentMimeType(mimeType)) {
      throw new Error(`Unsupported file type: ${mimeType}`);
    }

    const maxSize = maxSizeForMimeType(mimeType);
    if (file.size > maxSize) {
      throw new Error(
        `File ${file.name} is too large for type ${mimeType}. Maximum allowed is ${Math.round(maxSize / (1024 * 1024))}MB.`,
      );
    }

    totalSize += file.size;
    if (totalSize > MAX_TOTAL_ATTACHMENT_SIZE_BYTES) {
      throw new Error(
        `Total upload size exceeded. Maximum allowed is ${Math.round(MAX_TOTAL_ATTACHMENT_SIZE_BYTES / (1024 * 1024))}MB.`,
      );
    }

    prepared.push({
      fileName: normalizeFilename(file.name),
      mimeType,
      fileSizeBytes: file.size,
      data: Buffer.from(await file.arrayBuffer()),
      isImage: mimeType.startsWith('image/'),
    });
  }

  return prepared;
}

export async function extractAttachmentText(input: {
  mimeType: string;
  data: Buffer;
}) {
  const mimeType = input.mimeType.toLowerCase();

  if (mimeType === 'text/plain') {
    return input.data.toString('utf8').slice(0, 12000);
  }

  if (mimeType === 'application/pdf') {
    // We do not inject placeholder pseudo-content for PDF.
    // Gemini receives the raw file bytes separately as multimodal input.
    return null;
  }

  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    // We do not inject placeholder pseudo-content for DOCX.
    // Gemini receives the raw file bytes separately as multimodal input.
    return null;
  }

  return null;
}

export function buildAttachmentPromptContext(
  attachments: Array<{
    fileName: string;
    mimeType: string;
    extractedText?: string | null;
    isImage?: boolean;
  }>,
) {
  if (attachments.length === 0) {
    return '';
  }

  const lines = attachments.map((attachment, index) => {
    const preview =
      typeof attachment.extractedText === 'string' && attachment.extractedText.trim().length > 0
        ? attachment.extractedText.trim().slice(0, 2000)
        : attachment.isImage
          ? 'Image attached by user. Use visual/OCR reasoning directly from this image and do not infer unseen details.'
          : attachment.mimeType === 'application/pdf'
            ? 'PDF attached. No server-side text pre-extraction is available; inspect the attached PDF content directly.'
            : attachment.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              ? 'DOCX attached. No server-side text pre-extraction is available; inspect the attached DOCX content directly.'
              : 'No pre-extracted text available for this attachment.';

    return `Attachment ${index + 1}: ${attachment.fileName} (${attachment.mimeType})\n${preview}`;
  });

  return `User has attached files. PRIORITY RULES: (1) treat current attachments as primary truth, (2) avoid mixing unrelated previous file details, (3) if unreadable, say uncertain instead of guessing.\n\n${lines.join('\n\n')}`;
}

