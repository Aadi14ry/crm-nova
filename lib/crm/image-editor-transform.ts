import sharp from 'sharp';

import type {
  ImageEditorCropRect,
  ImageEditorDimensionPresetId,
  ImageEditorFormatId,
  ImageEditorSizePresetId,
} from './image-editor-types';

interface DimensionPreset {
  id: ImageEditorDimensionPresetId;
  width: number | null;
  height: number | null;
}

interface SizePreset {
  id: ImageEditorSizePresetId;
  maxBytes: number | null;
}

const DIMENSION_PRESETS: DimensionPreset[] = [
  { id: 'original', width: null, height: null },
  { id: 'signature', width: 300, height: 100 },
  { id: 'photo', width: 600, height: 600 },
  { id: 'a4', width: 2480, height: 3508 },
];

const SIZE_PRESETS: SizePreset[] = [
  { id: 'original', maxBytes: null },
  { id: '50kb', maxBytes: 50 * 1024 },
  { id: '150kb', maxBytes: 150 * 1024 },
  { id: '200kb', maxBytes: 200 * 1024 },
  { id: '300kb', maxBytes: 300 * 1024 },
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function resolveDimensionTarget(
  sourceWidth: number,
  sourceHeight: number,
  presetId: ImageEditorDimensionPresetId,
) {
  const preset = DIMENSION_PRESETS.find((entry) => entry.id === presetId) ?? DIMENSION_PRESETS[0];

  return {
    width: preset.width ?? sourceWidth,
    height: preset.height ?? sourceHeight,
  };
}

function resolveSizeBudget(presetId: ImageEditorSizePresetId) {
  const preset = SIZE_PRESETS.find((entry) => entry.id === presetId) ?? SIZE_PRESETS[0];
  return preset.maxBytes;
}

function normalizeCropRect(cropRect: ImageEditorCropRect, width: number, height: number): ImageEditorCropRect {
  const x = clamp(Math.floor(cropRect.x), 0, Math.max(0, width - 1));
  const y = clamp(Math.floor(cropRect.y), 0, Math.max(0, height - 1));
  const maxWidth = Math.max(1, width - x);
  const maxHeight = Math.max(1, height - y);

  return {
    x,
    y,
    width: clamp(Math.floor(cropRect.width), 1, maxWidth),
    height: clamp(Math.floor(cropRect.height), 1, maxHeight),
  };
}

function concatUint8Arrays(chunks: Uint8Array[]) {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  chunks.forEach((chunk) => {
    result.set(chunk, offset);
    offset += chunk.length;
  });
  return result;
}

async function applyScannerEnhancementLocal(sourceBinary: Buffer) {
  const meta = await sharp(sourceBinary).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const shortEdge = Math.min(width || 1400, height || 1400);

  // Mild denoise for camera grain while keeping details on document edges.
  const shouldDenoise = shortEdge >= 900;

  let pipeline = sharp(sourceBinary).rotate();
  if (shouldDenoise) {
    pipeline = pipeline.median(1);
  }

  // Professional "scanner-like" enhancement while preserving original colors.
  // - normalize/linear/gamma improves paper contrast and readability
  // - sharpen improves edge clarity for text and stamps
  // - slight saturation lift avoids washed-out output
  return pipeline
    .normalize()
    .linear(1.07, -4)
    .gamma(1.04)
    .modulate({ brightness: 1.02, saturation: 1.06 })
    .sharpen({ sigma: 1.1, m1: 0.9, m2: 2.0, x1: 2, y2: 10, y3: 20 })
    .toBuffer();
}

function createSingleImagePdfBlob(jpegBytes: Uint8Array, widthPx: number, heightPx: number): Blob {
  const encoder = new TextEncoder();
  const pdfHeader = encoder.encode('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');

  const pageWidthPt = Math.max(1, Number((widthPx * 0.75).toFixed(2)));
  const pageHeightPt = Math.max(1, Number((heightPx * 0.75).toFixed(2)));

  const object1 = encoder.encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const object2 = encoder.encode('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  const object3 = encoder.encode(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  const object4Header = encoder.encode(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  const object4Footer = encoder.encode('\nendstream\nendobj\n');
  const object4 = concatUint8Arrays([object4Header, jpegBytes, object4Footer]);

  const contentStream = encoder.encode(`q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`);
  const object5Header = encoder.encode(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n`);
  const object5Footer = encoder.encode('\nendstream\nendobj\n');
  const object5 = concatUint8Arrays([object5Header, contentStream, object5Footer]);

  const objects = [object1, object2, object3, object4, object5];
  const chunks: Uint8Array[] = [pdfHeader];
  const offsets: number[] = [0];
  let currentOffset = pdfHeader.length;

  objects.forEach((objectBytes) => {
    offsets.push(currentOffset);
    chunks.push(objectBytes);
    currentOffset += objectBytes.length;
  });

  const xrefStart = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  chunks.push(encoder.encode(xref));

  const blobParts: BlobPart[] = chunks.map((chunk) => {
    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    return copy;
  });
  return new Blob(blobParts, { type: 'application/pdf' });
}

async function toJpegWithBudget(binary: Buffer, maxBytes: number | null) {
  const qualitySteps = [92, 84, 76, 68, 60, 52, 44, 36, 28, 20];
  let selected = await sharp(binary).jpeg({ quality: qualitySteps[0], mozjpeg: true }).toBuffer();

  if (maxBytes) {
    for (let index = 1; selected.length > maxBytes && index < qualitySteps.length; index += 1) {
      selected = await sharp(binary).jpeg({ quality: qualitySteps[index], mozjpeg: true }).toBuffer();
    }
  }

  const metadata = await sharp(selected).metadata();
  return {
    buffer: selected,
    mimeType: 'image/jpeg' as const,
    widthPx: metadata.width ?? null,
    heightPx: metadata.height ?? null,
  };
}

async function toPngWithBudget(binary: Buffer, maxBytes: number | null) {
  let working = await sharp(binary).png({ compressionLevel: 9, effort: 10 }).toBuffer();

  if (maxBytes) {
    for (let step = 0; step < 8 && working.length > maxBytes; step += 1) {
      const metadata = await sharp(working).metadata();
      const width = metadata.width ?? 0;
      const height = metadata.height ?? 0;

      if (!width || !height) {
        break;
      }

      const ratio = clamp(Math.sqrt(maxBytes / Math.max(working.length, 1)) * 0.96, 0.6, 1);
      const nextWidth = Math.max(32, Math.floor(width * ratio));
      const nextHeight = Math.max(32, Math.floor(height * ratio));

      if (nextWidth === width || nextHeight === height) {
        break;
      }

      working = await sharp(working)
        .resize(nextWidth, nextHeight, {
          fit: 'fill',
          kernel: sharp.kernel.lanczos3,
        })
        .png({ compressionLevel: 9, effort: 10 })
        .toBuffer();
    }
  }

  const finalMeta = await sharp(working).metadata();
  return {
    buffer: working,
    mimeType: 'image/png' as const,
    widthPx: finalMeta.width ?? null,
    heightPx: finalMeta.height ?? null,
  };
}

async function exportByFormat(options: {
  sourceBinary: Buffer;
  format: ImageEditorFormatId;
  sizePreset: ImageEditorSizePresetId;
  scannerEnhance?: boolean;
}) {
  const maxBytes = resolveSizeBudget(options.sizePreset);
  const source = options.scannerEnhance
    ? await applyScannerEnhancementLocal(options.sourceBinary)
    : options.sourceBinary;

  if (options.format === 'jpg') {
    return toJpegWithBudget(source, maxBytes);
  }

  if (options.format === 'png') {
    return toPngWithBudget(source, maxBytes);
  }

  const jpeg = await toJpegWithBudget(source, maxBytes ? Math.max(8 * 1024, maxBytes - 4096) : null);
  const pdfBlob = createSingleImagePdfBlob(
    new Uint8Array(jpeg.buffer),
    jpeg.widthPx ?? 1,
    jpeg.heightPx ?? 1,
  );

  return {
    buffer: Buffer.from(await pdfBlob.arrayBuffer()),
    mimeType: 'application/pdf' as const,
    widthPx: jpeg.widthPx,
    heightPx: jpeg.heightPx,
  };
}

export async function applyCropTransform(options: {
  sourceBinary: Buffer;
  cropRect: ImageEditorCropRect;
  rotateDeg?: number;
  outputFormat: ImageEditorFormatId;
  sizePreset: ImageEditorSizePresetId;
}) {
  const sourceMeta = await sharp(options.sourceBinary).metadata();
  const sourceWidth = sourceMeta.width ?? 0;
  const sourceHeight = sourceMeta.height ?? 0;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('Unable to determine source dimensions for crop transform.');
  }

  const normalized = normalizeCropRect(options.cropRect, sourceWidth, sourceHeight);
  const rotateDeg = ((options.rotateDeg ?? 0) % 360 + 360) % 360;

  let transformed = sharp(options.sourceBinary).extract({
    left: normalized.x,
    top: normalized.y,
    width: normalized.width,
    height: normalized.height,
  });

  if (rotateDeg !== 0) {
    transformed = transformed.rotate(rotateDeg, {
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
  }

  const croppedBinary = await transformed.toBuffer();
  return exportByFormat({
    sourceBinary: croppedBinary,
    format: options.outputFormat,
    sizePreset: options.sizePreset,
  });
}

export async function applyRotateTransform(options: {
  sourceBinary: Buffer;
  rotateDeg: number;
  outputFormat: ImageEditorFormatId;
  sizePreset: ImageEditorSizePresetId;
}) {
  const rotateDeg = ((options.rotateDeg ?? 0) % 360 + 360) % 360;
  const rotatedBinary =
    rotateDeg === 0
      ? options.sourceBinary
      : await sharp(options.sourceBinary)
          .rotate(rotateDeg, {
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          })
          .toBuffer();

  return exportByFormat({
    sourceBinary: rotatedBinary,
    format: options.outputFormat,
    sizePreset: options.sizePreset,
  });
}

export async function applyPresetTransform(options: {
  sourceBinary: Buffer;
  outputFormat: ImageEditorFormatId;
  dimensionPreset: ImageEditorDimensionPresetId;
  sizePreset: ImageEditorSizePresetId;
  scannerEnhance?: boolean;
}) {
  const sourceMeta = await sharp(options.sourceBinary).metadata();
  const sourceWidth = sourceMeta.width ?? 0;
  const sourceHeight = sourceMeta.height ?? 0;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('Unable to determine source dimensions for preset transform.');
  }

  const target = resolveDimensionTarget(sourceWidth, sourceHeight, options.dimensionPreset);
  const resized =
    target.width === sourceWidth && target.height === sourceHeight
      ? options.sourceBinary
      : await sharp(options.sourceBinary)
          .resize(target.width, target.height, {
            fit: 'fill',
            kernel: sharp.kernel.lanczos3,
          })
          .toBuffer();

  return exportByFormat({
    sourceBinary: resized,
    format: options.outputFormat,
    sizePreset: options.sizePreset,
    scannerEnhance: options.scannerEnhance,
  });
}

