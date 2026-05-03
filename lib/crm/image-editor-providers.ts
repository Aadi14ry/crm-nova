import sharp from 'sharp';

import { getImageEditorProviderConfig } from './image-editor-env';
import { createAbortSignal, runWithRetries } from './image-editor-utils';
import { applyPresetTransform } from './image-editor-transform';
import type { ImageEditorFormatId, ImageEditorSizePresetId } from './image-editor-types';

export interface ImageProviderResult {
  providerName: string;
  mimeType: string;
  binary: Buffer;
  latencyMs: number;
}

function assertImageResponse(response: Response, providerName: string) {
  const contentType = (response.headers.get('content-type') ?? '')
    .split(';')[0]
    ?.trim()
    .toLowerCase();

  if (!contentType.startsWith('image/')) {
    throw new Error(`${providerName} returned unsupported media type: ${contentType || 'unknown'}`);
  }

  return contentType;
}

export async function removeBackgroundWithProvider(options: {
  sourceBinary: Buffer;
  sourceMimeType: string;
}): Promise<ImageProviderResult> {
  const config = getImageEditorProviderConfig();
  const providerName = 'remove.bg';

  const startedAt = Date.now();

  const binary = await runWithRetries(async () => {
    const abort = createAbortSignal(config.providerTimeoutMs);
    try {
      const form = new FormData();
      form.append(
        'image_file',
        new Blob([new Uint8Array(options.sourceBinary)]),
        'source-image',
      );
      form.append('size', 'auto');
      form.append('format', 'png');

      const response = await fetch(`${config.removeBackgroundApiBaseUrl}/removebg`, {
        method: 'POST',
        headers: {
          'X-Api-Key': config.removeBackgroundApiKey,
        },
        body: form,
        cache: 'no-store',
        signal: abort.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`remove.bg failed (${response.status}): ${errorText || response.statusText}`);
      }

      assertImageResponse(response, providerName);
      return Buffer.from(await response.arrayBuffer());
    } finally {
      abort.cleanup();
    }
  }, config.providerMaxRetries);

  const whiteBackgroundBinary = await sharp(binary)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .png({ compressionLevel: 9, effort: 10 })
    .toBuffer();

  return {
    providerName,
    mimeType: 'image/png',
    binary: whiteBackgroundBinary,
    latencyMs: Date.now() - startedAt,
  };
}

export async function enhanceScannerWithProvider(options: {
  sourceBinary: Buffer;
  sourceMimeType: string;
  outputFormat?: ImageEditorFormatId;
  sizePreset?: ImageEditorSizePresetId;
}): Promise<ImageProviderResult> {
  const providerName = 'local-scanner-enhance';

  const startedAt = Date.now();

  const transformed = await applyPresetTransform({
    sourceBinary: options.sourceBinary,
    outputFormat: options.outputFormat ?? 'png',
    dimensionPreset: 'original',
    sizePreset: options.sizePreset ?? 'original',
    scannerEnhance: true,
  });

  return {
    providerName,
    mimeType: transformed.mimeType,
    binary: transformed.buffer,
    latencyMs: Date.now() - startedAt,
  };
}

