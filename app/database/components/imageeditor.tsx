'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Loader2, Redo2, RotateCw, Trash2, Undo2 } from 'lucide-react';

const INITIAL_GALLERY_IMAGES = [
  '/clientimages/image.png',
  '/clientimages/image1.png',
  '/clientimages/image2.png',
  '/clientimages/image3.jpg',
  '/clientimages/image4.jpeg',
  '/clientimages/image5.jpg',
  '/clientimages/image6.jpg',
];

type PreviewToolId =
  | 'remove-background'
  | 'crop'
  | 'dimensions'
  | 'size'
  | 'scanner'
  | 'download'
  | 'copy'
  | 'delete'
  | 'undo'
  | 'redo';

type DropdownToolId = 'dimensions' | 'size';
type ActionDirection = 'undo' | 'redo';

type DimensionPresetId = 'original' | 'signature' | 'photo' | 'a4';
type SizePresetId = 'original' | '50kb' | '150kb' | '200kb' | '300kb';
type DownloadFormatId = 'jpg' | 'png' | 'pdf';
type ProcessingScope = 'global' | string;

interface DimensionPreset {
  id: DimensionPresetId;
  label: string;
}

interface SizePreset {
  id: SizePresetId;
  label: string;
}

interface DownloadFormatPreset {
  id: DownloadFormatId;
  label: string;
}

interface OpenDropdownState {
  toolId: DropdownToolId;
  imageSrc: string;
  contextKey: string;
}

interface ImageDescriptor {
  sourceMessageId: string;
  sourcePhoneE164: string;
  sourceUrl: string;
}

interface EditorVersionSummary {
  index: number;
  mimeType: string;
  widthPx: number | null;
  heightPx: number | null;
  byteSize: number | null;
  viewUrl: string;
  downloadUrl: string;
  actionType: string;
  createdAt: string;
}

interface EditorAssetSummary {
  id: string;
  conversationId: string;
  sourceMessageId: string;
  sourcePhoneE164: string;
  sourceUrl: string;
  currentRevision: number;
  currentVersionIndex: number;
  maxVersionIndex: number;
  canUndo: boolean;
  canRedo: boolean;
  selectedDimensionPreset: DimensionPresetId;
  selectedSizePreset: SizePresetId;
  selectedFormat: DownloadFormatId;
  currentVersion: EditorVersionSummary;
}

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CropDialogState {
  assetId: string;
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  cropRect: CropRect;
  rotateDeg: number;
}

interface PendingDeleteUndoState {
  sourceMessageId: string;
  descriptor: ImageDescriptor;
  galleryImage: string;
  galleryIndex: number;
  wasPreviewOpen: boolean;
}

interface ImageFeedbackState {
  kind: 'success' | 'error';
  message: string;
}

interface CopyResult {
  usedNativeClipboard: boolean;
}

const PREVIEW_TOOLS: { id: PreviewToolId; label: string; iconSrc: string }[] = [
  { id: 'remove-background', label: 'Remove background', iconSrc: '/editor-icon/remove%20background.png' },
  { id: 'crop', label: 'Crop', iconSrc: '/editor-icon/crop.png' },
  { id: 'dimensions', label: 'Dimensions', iconSrc: '/editor-icon/Dimensions.png' },
  { id: 'size', label: 'Size', iconSrc: '/editor-icon/Size.png' },
  { id: 'scanner', label: 'Scanner', iconSrc: '/editor-icon/scanner.png' },
  { id: 'download', label: 'Download', iconSrc: '/editor-icon/download.png' },
  { id: 'copy', label: 'Copy', iconSrc: '/editor-icon/Copy.png' },
  { id: 'delete', label: 'Delete', iconSrc: '' },
  { id: 'undo', label: 'Undo', iconSrc: '' },
  { id: 'redo', label: 'Redo', iconSrc: '' },
];

const DIMENSION_PRESETS: DimensionPreset[] = [
  { id: 'original', label: 'Original' },
  { id: 'signature', label: '300 × 100 px (signature)' },
  { id: 'photo', label: '600 × 600 px (photo)' },
  { id: 'a4', label: '2480 × 3508 px (A4)' },
];

const SIZE_PRESETS: SizePreset[] = [
  { id: 'original', label: 'Original' },
  { id: '50kb', label: '50 KB' },
  { id: '150kb', label: '150 KB' },
  { id: '200kb', label: '200 KB' },
  { id: '300kb', label: '300 KB' },
];

const DOWNLOAD_FORMAT_PRESETS: DownloadFormatPreset[] = [
  { id: 'jpg', label: 'JPG' },
  { id: 'png', label: 'PNG' },
  { id: 'pdf', label: 'PDF' },
];

const PREVIEW_TOOLBAR_CONTEXT_KEY = 'preview-toolbar';
const CROP_MIN_SIZE = 24;

interface ImageEditorProps {
  conversationId?: string;
  initialImages?: string[];
  initialImageDescriptors?: ImageDescriptor[];
  refreshToken?: number;
}

function sanitizeGalleryImages(images?: string[]) {
  const source = images ?? INITIAL_GALLERY_IMAGES;
  const unique = new Set<string>();

  source.forEach((value) => {
    if (typeof value !== 'string') {
      return;
    }

    const normalized = value.trim();
    if (!normalized) {
      return;
    }

    unique.add(normalized);
  });

  return [...unique];
}

function sanitizeDescriptors(descriptors?: ImageDescriptor[]) {
  if (!descriptors) {
    return [] as ImageDescriptor[];
  }

  return descriptors
    .filter((entry) => Boolean(entry?.sourceMessageId && entry?.sourcePhoneE164 && entry?.sourceUrl))
    .map((entry) => ({
      sourceMessageId: entry.sourceMessageId.trim(),
      sourcePhoneE164: entry.sourcePhoneE164.trim(),
      sourceUrl: entry.sourceUrl.trim(),
    }))
    .filter((entry) => Boolean(entry.sourceMessageId && entry.sourcePhoneE164 && entry.sourceUrl));
}

function isDropdownToolId(toolId: PreviewToolId): toolId is DropdownToolId {
  return toolId === 'dimensions' || toolId === 'size';
}

function toolActionType(toolId: PreviewToolId):
  | 'remove-background'
  | 'scanner-enhance'
  | 'dimensions'
  | 'size'
  | 'format-conversion'
  | null {
  if (toolId === 'remove-background') {
    return 'remove-background';
  }

  if (toolId === 'scanner') {
    return 'scanner-enhance';
  }

  if (toolId === 'dimensions') {
    return 'dimensions';
  }

  if (toolId === 'size') {
    return 'size';
  }

  return null;
}

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeRotationDeg(value: number) {
  return ((value % 360) + 360) % 360;
}

function getDisplayCropDimensions(naturalWidth: number, naturalHeight: number, rotateDeg: number) {
  const normalized = normalizeRotationDeg(rotateDeg);

  if (normalized === 90 || normalized === 270) {
    return {
      width: naturalHeight,
      height: naturalWidth,
    };
  }

  return {
    width: naturalWidth,
    height: naturalHeight,
  };
}

function rotateCropRectForDisplay(cropRect: CropRect, naturalWidth: number, naturalHeight: number, rotateDeg: number) {
  const normalized = normalizeRotationDeg(rotateDeg);

  if (normalized === 90) {
    return {
      x: naturalHeight - (cropRect.y + cropRect.height),
      y: cropRect.x,
      width: cropRect.height,
      height: cropRect.width,
    };
  }

  if (normalized === 180) {
    return {
      x: naturalWidth - (cropRect.x + cropRect.width),
      y: naturalHeight - (cropRect.y + cropRect.height),
      width: cropRect.width,
      height: cropRect.height,
    };
  }

  if (normalized === 270) {
    return {
      x: cropRect.y,
      y: naturalWidth - (cropRect.x + cropRect.width),
      width: cropRect.height,
      height: cropRect.width,
    };
  }

  return cropRect;
}

function transformCropDeltaForRotation(deltaX: number, deltaY: number, rotateDeg: number) {
  const normalized = normalizeRotationDeg(rotateDeg);

  if (normalized === 90) {
    return {
      deltaX: deltaY,
      deltaY: -deltaX,
    };
  }

  if (normalized === 180) {
    return {
      deltaX: -deltaX,
      deltaY: -deltaY,
    };
  }

  if (normalized === 270) {
    return {
      deltaX: -deltaY,
      deltaY: deltaX,
    };
  }

  return { deltaX, deltaY };
}

function safeJsonParse<T>(value: unknown): T | null {
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return null;
  }
}

function isRenderableImageMimeType(mimeType: string | null | undefined) {
  return typeof mimeType === 'string' && mimeType.startsWith('image/');
}

function resolveRenderableImageUrl(
  asset?: Pick<EditorAssetSummary, 'sourceUrl' | 'currentVersion' | 'currentVersionIndex'> | null,
  fallback?: string | null,
) {
  if (asset && typeof asset.currentVersionIndex === 'number' && asset.currentVersionIndex <= 0 && fallback) {
    return fallback;
  }

  if (asset && isRenderableImageMimeType(asset.currentVersion?.mimeType) && asset.currentVersion?.viewUrl) {
    return asset.currentVersion.viewUrl;
  }

  return fallback ?? asset?.sourceUrl ?? null;
}

function isRevisionConflictErrorMessage(message: string) {
  return message.toLowerCase().includes('changed by another user');
}

function buildPositionedImageFileName(
  sourceMessageId: string,
  descriptors: ImageDescriptor[],
  extension: 'jpg' | 'png' | 'pdf',
) {
  const index = descriptors.findIndex((entry) => entry.sourceMessageId === sourceMessageId);
  const position = index >= 0 ? index + 1 : 1;
  return `image${position}.${extension}`;
}

function loadImageElement(sourceUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.decoding = 'async';
    image.onload = () => {
      resolve(image);
    };
    image.onerror = () => {
      reject(new Error('Failed to load image.'));
    };
    image.src = sourceUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode image from canvas.'));
        return;
      }

      resolve(blob);
    }, type);
  });
}

async function copyBlobToClipboard(blob: Blob): Promise<CopyResult> {
  if (!navigator.clipboard?.write) {
    return {
      usedNativeClipboard: false,
    };
  }

  let normalizedBlob = blob;

  if (blob.type !== 'image/png') {
    if (blob.type && !blob.type.startsWith('image/')) {
      throw new Error('Clipboard copy supports image output only.');
    }

    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await loadImageElement(objectUrl);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, image.naturalWidth);
      canvas.height = Math.max(1, image.naturalHeight);

      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('Unable to initialize canvas context for clipboard copy.');
      }

      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      normalizedBlob = await canvasToBlob(canvas, 'image/png');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  await navigator.clipboard.write([
    new ClipboardItem({
      [normalizedBlob.type || 'image/png']: normalizedBlob,
    }),
  ]);

  return {
    usedNativeClipboard: true,
  };
}

async function downloadBlobToDevice(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.target = '_self';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export function ImageEditor({
  conversationId,
  initialImages,
  initialImageDescriptors,
  refreshToken = 0,
}: ImageEditorProps) {
  const [draggedImageIndex, setDraggedImageIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [galleryImages, setGalleryImages] = useState<string[]>(() => sanitizeGalleryImages(initialImages));
  const [galleryDescriptors, setGalleryDescriptors] = useState<ImageDescriptor[]>(() =>
    sanitizeDescriptors(initialImageDescriptors),
  );
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState<OpenDropdownState | null>(null);
  const [assetsBySourceMessageId, setAssetsBySourceMessageId] = useState<Record<string, EditorAssetSummary>>({});
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingScope, setProcessingScope] = useState<ProcessingScope>('global');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [imageFeedbackByAssetId, setImageFeedbackByAssetId] = useState<
    Record<string, ImageFeedbackState>
  >({});
  const [pendingDeleteUndo, setPendingDeleteUndo] = useState<PendingDeleteUndoState | null>(null);
  const [copied, setCopied] = useState(false);
  const [cropDialog, setCropDialog] = useState<CropDialogState | null>(null);
  const [inlineCropByImageSrc, setInlineCropByImageSrc] = useState<Record<string, CropDialogState>>({});
  const [cropLayoutTick, setCropLayoutTick] = useState(0);
  const [cropDragging, setCropDragging] = useState<
    | {
        handle:
          | 'move'
          | 'n'
          | 's'
          | 'e'
          | 'w'
          | 'ne'
          | 'nw'
          | 'se'
          | 'sw';
        pointerId: number;
        startX: number;
        startY: number;
        startRect: CropRect;
      }
    | null
  >(null);

  const cropImageContainerRef = useRef<HTMLDivElement | null>(null);
  const cropImageRef = useRef<HTMLImageElement | null>(null);
  const deleteUndoTimerRef = useRef<number | null>(null);
  const feedbackTimersRef = useRef<Record<string, number>>({});
  const isPreviewOpenRef = useRef(false);
  const latestPreviewSourceMessageIdRef = useRef<string | null>(null);
  const lastBootstrapSignatureRef = useRef<string>('');

  const clearDeleteUndoTimer = useCallback(() => {
    if (deleteUndoTimerRef.current !== null) {
      window.clearTimeout(deleteUndoTimerRef.current);
      deleteUndoTimerRef.current = null;
    }
  }, []);

  const clearImageFeedbackTimer = useCallback((assetId: string) => {
    const timer = feedbackTimersRef.current[assetId];
    if (timer !== undefined) {
      window.clearTimeout(timer);
      delete feedbackTimersRef.current[assetId];
    }
  }, []);

  const clearImageFeedback = useCallback(
    (assetId: string) => {
      clearImageFeedbackTimer(assetId);
      setImageFeedbackByAssetId((previous) => {
        if (!previous[assetId]) {
          return previous;
        }

        const next = { ...previous };
        delete next[assetId];
        return next;
      });
    },
    [clearImageFeedbackTimer],
  );

  const pushImageFeedback = useCallback(
    (assetId: string, feedback: ImageFeedbackState) => {
      if (!assetId) {
        return;
      }

      clearImageFeedbackTimer(assetId);

      setImageFeedbackByAssetId((previous) => ({
        ...previous,
        [assetId]: feedback,
      }));

      feedbackTimersRef.current[assetId] = window.setTimeout(() => {
        setImageFeedbackByAssetId((previous) => {
          if (!previous[assetId]) {
            return previous;
          }

          const next = { ...previous };
          delete next[assetId];
          return next;
        });
        delete feedbackTimersRef.current[assetId];
      }, 2200);
    },
    [clearImageFeedbackTimer],
  );

  useEffect(() => {
    return () => {
      clearDeleteUndoTimer();
    };
  }, [clearDeleteUndoTimer]);

  useEffect(() => {
    return () => {
      Object.values(feedbackTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      feedbackTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    setIsTouchDevice(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  useEffect(() => {
    if (!cropDialog) {
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      setCropLayoutTick((value) => value + 1);
    });

    const handleResize = () => {
      setCropLayoutTick((value) => value + 1);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('resize', handleResize);
    };
  }, [cropDialog]);

  useEffect(() => {
    isPreviewOpenRef.current = Boolean(previewImage);
  }, [previewImage]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-editor-toolbar-root="true"]')) {
        return;
      }
      setOpenDropdown(null);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
        setCropDialog(null);
        setInlineCropByImageSrc({});
        setCropDragging(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const descriptorByImageSrc = useMemo(() => {
    const mapping = new Map<string, ImageDescriptor>();
    galleryImages.forEach((image, index) => {
      const descriptor = galleryDescriptors[index];
      if (descriptor) {
        mapping.set(image, descriptor);

        const currentAsset = assetsBySourceMessageId[descriptor.sourceMessageId];
        if (currentAsset?.currentVersion?.viewUrl) {
          mapping.set(currentAsset.currentVersion.viewUrl, descriptor);
        }
      }
    });
    return mapping;
  }, [assetsBySourceMessageId, galleryDescriptors, galleryImages]);

  useEffect(() => {
    if (!previewImage) {
      latestPreviewSourceMessageIdRef.current = null;
      return;
    }

    const descriptor = descriptorByImageSrc.get(previewImage);
    latestPreviewSourceMessageIdRef.current = descriptor?.sourceMessageId ?? null;
  }, [descriptorByImageSrc, previewImage]);

  const activeDescriptor = previewImage ? descriptorByImageSrc.get(previewImage) ?? null : null;
  const activeAsset = activeAssetId
    ? Object.values(assetsBySourceMessageId).find((asset) => asset.id === activeAssetId) ?? null
    : activeDescriptor
      ? assetsBySourceMessageId[activeDescriptor.sourceMessageId] ?? null
      : null;

  const selectedDimensionPresetId: DimensionPresetId = activeAsset?.selectedDimensionPreset ?? 'original';
  const selectedSizePresetId: SizePresetId = activeAsset?.selectedSizePreset ?? 'original';
  const selectedDownloadFormatId: DownloadFormatId = activeAsset?.selectedFormat ?? 'png';
  const isPreviewProcessing = Boolean(isProcessing && activeAsset && processingScope === activeAsset.id);
  const previewFeedback = activeAsset ? imageFeedbackByAssetId[activeAsset.id] : null;
  const isAnyInlineCropEditing = Object.keys(inlineCropByImageSrc).length > 0;

  const resolveAssetByImageSrc = useCallback(
    (imageSrc: string | null | undefined) => {
      if (!imageSrc) {
        return activeAsset;
      }

      const descriptor = descriptorByImageSrc.get(imageSrc);
      if (!descriptor) {
        return activeAsset;
      }

      return assetsBySourceMessageId[descriptor.sourceMessageId] ?? activeAsset;
    },
    [activeAsset, assetsBySourceMessageId, descriptorByImageSrc],
  );

  const resolveAssetTarget = useCallback(
    (imageSrc?: string | null, preferredAssetId?: string | null) => {
      if (preferredAssetId) {
        const byId = Object.values(assetsBySourceMessageId).find((asset) => asset.id === preferredAssetId) ?? null;
        if (byId) {
          return byId;
        }
      }

      return resolveAssetByImageSrc(imageSrc);
    },
    [assetsBySourceMessageId, resolveAssetByImageSrc],
  );

  const resetDragState = useCallback(() => {
    setDraggedImageIndex(null);
    setDropTargetIndex(null);
  }, []);

  useEffect(() => {
    let alive = true;

    const bootstrapAssetsFromIncomingImages = async () => {
      const incomingDescriptors = sanitizeDescriptors(initialImageDescriptors);
      const incomingImages = sanitizeGalleryImages(initialImages);

      const bootstrapSignature = JSON.stringify({
        conversationId: conversationId ?? '',
        refreshToken,
        descriptors: incomingDescriptors,
        images: incomingImages,
      });

      if (lastBootstrapSignatureRef.current === bootstrapSignature) {
        return;
      }

      lastBootstrapSignatureRef.current = bootstrapSignature;

      if (!conversationId) {
        if (!alive) {
          return;
        }

        setAssetsBySourceMessageId({});
        setGalleryDescriptors(incomingDescriptors);
        setGalleryImages(incomingImages);
        setActiveAssetId(null);
        setPreviewImage(null);
        return;
      }

      if (incomingDescriptors.length === 0) {
        if (!alive) {
          return;
        }

        setAssetsBySourceMessageId({});
        setGalleryDescriptors([]);
        setGalleryImages([]);
        setActiveAssetId(null);
        setPreviewImage(null);
        return;
      }

      setIsBootstrapping(true);
      setErrorMessage('');

      try {
        const response = await fetch('/api/database/image-editor/bootstrap', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            conversationId,
            images: incomingDescriptors,
          }),
        });

        if (!response.ok) {
          const payload = safeJsonParse<{ error?: string }>(await response.text());
          throw new Error(payload?.error || 'Failed to initialize image editor assets.');
        }

        const payload = (await response.json()) as {
          assets?: EditorAssetSummary[];
          deletedSourceMessageIds?: string[];
        };

        if (!alive) {
          return;
        }

        const assets = Array.isArray(payload.assets) ? payload.assets : [];
        const deletedSourceIds = new Set(
          Array.isArray(payload.deletedSourceMessageIds)
            ? payload.deletedSourceMessageIds.filter(
                (value): value is string => typeof value === 'string' && value.trim().length > 0,
              )
            : [],
        );

        const nextMap: Record<string, EditorAssetSummary> = {};
        assets.forEach((asset) => {
          nextMap[asset.sourceMessageId] = asset;
        });

        const paired = incomingDescriptors.map((descriptor, index) => ({
          descriptor,
          image: incomingImages[index] ?? descriptor.sourceUrl,
        }));

        const filtered =
          deletedSourceIds.size > 0
            ? paired.filter(({ descriptor }) => !deletedSourceIds.has(descriptor.sourceMessageId))
            : paired;

        const nextDescriptors = filtered.map(({ descriptor }) => descriptor);
        const nextImages = filtered.map(({ image, descriptor }) => {
          const asset = nextMap[descriptor.sourceMessageId];
          return resolveRenderableImageUrl(asset, image) ?? image;
        });

        setAssetsBySourceMessageId(nextMap);
        setGalleryDescriptors(nextDescriptors);
        setGalleryImages(nextImages);

        if (isPreviewOpenRef.current) {
          const previewSourceMessageId = latestPreviewSourceMessageIdRef.current;
          if (!previewSourceMessageId) {
            setActiveAssetId(null);
            setPreviewImage(null);
            return;
          }

          const nextDescriptor = nextDescriptors.find(
            (entry) => entry.sourceMessageId === previewSourceMessageId,
          );
          const nextAsset = nextMap[previewSourceMessageId];

          if (!nextDescriptor || !nextAsset) {
            setActiveAssetId(null);
            setPreviewImage(null);
            return;
          }

          setActiveAssetId(nextAsset.id);
          setPreviewImage(resolveRenderableImageUrl(nextAsset, nextDescriptor.sourceUrl));
        }
      } catch (error) {
        if (!alive) {
          return;
        }

        const message = error instanceof Error ? error.message : 'Failed to initialize image editor assets.';
        setErrorMessage(message);
      } finally {
        if (alive) {
          setIsBootstrapping(false);
        }
      }
    };

    void bootstrapAssetsFromIncomingImages();

    return () => {
      alive = false;
    };
  }, [conversationId, initialImageDescriptors, initialImages, refreshToken]);

  const bootstrapAssetForDescriptor = useCallback(
    async (descriptor: ImageDescriptor) => {
      if (!conversationId) {
        return null;
      }

      setIsBootstrapping(true);
      setErrorMessage('');

      try {
        const response = await fetch('/api/database/image-editor/bootstrap', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            conversationId,
            images: [descriptor],
          }),
        });

        if (!response.ok) {
          const payload = safeJsonParse<{ error?: string }>(await response.text());
          throw new Error(payload?.error || 'Failed to initialize image asset.');
        }

      const payload = (await response.json()) as { assets?: EditorAssetSummary[] };
      const assets = Array.isArray(payload.assets) ? payload.assets : [];
      if (assets.length === 0) {
        return null;
      }

      const mappedAssetsBySourceMessageId: Record<string, EditorAssetSummary> = {};
      assets.forEach((asset) => {
        mappedAssetsBySourceMessageId[asset.sourceMessageId] = asset;
      });

      setAssetsBySourceMessageId((previous) => {
        const merged = { ...previous };
        assets.forEach((asset) => {
          merged[asset.sourceMessageId] = asset;
        });
        return merged;
      });
      setGalleryImages((previous) =>
        previous.map((image, index) => {
          const targetDescriptor = galleryDescriptors[index];
          if (!targetDescriptor) {
            return image;
          }

          const asset = mappedAssetsBySourceMessageId[targetDescriptor.sourceMessageId];
          return resolveRenderableImageUrl(asset, image) ?? image;
        }),
      );

        return assets.find((asset) => asset.sourceMessageId === descriptor.sourceMessageId) ?? assets[0] ?? null;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to initialize image asset.';
        setErrorMessage(message);
        return null;
      } finally {
        setIsBootstrapping(false);
      }
    },
    [conversationId, galleryDescriptors],
  );

  const ensureAssetReady = useCallback(
    async (imageSrc?: string | null, preferredAssetId?: string | null) => {
      const existing = resolveAssetTarget(imageSrc, preferredAssetId);
      if (existing) {
        return existing;
      }

      const descriptor = (imageSrc ? descriptorByImageSrc.get(imageSrc) : null) ?? activeDescriptor;
      if (!descriptor) {
        return null;
      }

      const bootstrapped = await bootstrapAssetForDescriptor(descriptor);
      if (!bootstrapped) {
        return null;
      }

      return bootstrapped;
    },
    [activeDescriptor, bootstrapAssetForDescriptor, descriptorByImageSrc, resolveAssetTarget],
  );

  useEffect(() => {
    if (!previewImage) {
      return;
    }

    const descriptor = descriptorByImageSrc.get(previewImage);
    if (!descriptor) {
      return;
    }

    const asset = assetsBySourceMessageId[descriptor.sourceMessageId];
    if (asset) {
      setActiveAssetId(asset.id);
    }
  }, [assetsBySourceMessageId, descriptorByImageSrc, previewImage]);

  useEffect(() => {
    if (!statusMessage) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setStatusMessage('');
    }, 2200);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [statusMessage]);

  const executeAssetAction = useCallback(
    async (options: {
      asset?: EditorAssetSummary | null;
      actionType:
        | 'remove-background'
        | 'scanner-enhance'
        | 'crop'
        | 'rotate'
        | 'dimensions'
        | 'size'
        | 'format-conversion';
      payload?: Record<string, unknown>;
      preferences?: Partial<{
        selectedDimensionPreset: DimensionPresetId;
        selectedSizePreset: SizePresetId;
        selectedFormat: DownloadFormatId;
      }>;
      successMessage: string;
    }): Promise<EditorAssetSummary> => {
      const targetAsset = options.asset ?? activeAsset;
      if (!targetAsset) {
        throw new Error('Image asset is not ready.');
      }

        setIsProcessing(true);
        setProcessingScope(targetAsset.id);
        clearImageFeedback(targetAsset.id);
        setErrorMessage('');
        setStatusMessage('Processing...');

      try {
        const response = await fetch('/api/database/image-editor/action', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            assetId: targetAsset.id,
            expectedRevision: targetAsset.currentRevision,
            idempotencyKey: makeIdempotencyKey(),
            actionType: options.actionType,
            payload: options.payload,
            preferences: {
              selectedDimensionPreset:
                options.preferences?.selectedDimensionPreset ?? targetAsset.selectedDimensionPreset,
              selectedSizePreset: options.preferences?.selectedSizePreset ?? targetAsset.selectedSizePreset,
              selectedFormat: options.preferences?.selectedFormat ?? targetAsset.selectedFormat,
            },
          }),
        });

        if (!response.ok) {
          const payload = safeJsonParse<{ error?: string }>(await response.text());
          if (payload?.error && isRevisionConflictErrorMessage(payload.error)) {
            const refreshedAsset = await ensureAssetReady(previewImage, targetAsset.id);
            if (refreshedAsset) {
              if (options.actionType === 'format-conversion') {
                const retryResponse = await fetch('/api/database/image-editor/action', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    assetId: refreshedAsset.id,
                    expectedRevision: refreshedAsset.currentRevision,
                    idempotencyKey: makeIdempotencyKey(),
                    actionType: options.actionType,
                    payload: options.payload,
                    preferences: {
                      selectedDimensionPreset:
                        options.preferences?.selectedDimensionPreset ?? refreshedAsset.selectedDimensionPreset,
                      selectedSizePreset:
                        options.preferences?.selectedSizePreset ?? refreshedAsset.selectedSizePreset,
                      selectedFormat: options.preferences?.selectedFormat ?? refreshedAsset.selectedFormat,
                    },
                  }),
                });

                if (!retryResponse.ok) {
                  const retryPayload = safeJsonParse<{ error?: string }>(await retryResponse.text());
                  throw new Error(retryPayload?.error || 'Image editor action failed.');
                }

                const retryPayload = (await retryResponse.json()) as { asset?: EditorAssetSummary };
                if (!retryPayload.asset) {
                  throw new Error('Image editor action response is missing updated asset state.');
                }

                setAssetsBySourceMessageId((previous) => ({
                  ...previous,
                  [retryPayload.asset!.sourceMessageId]: retryPayload.asset!,
                }));
                setGalleryImages((previous) =>
                  previous.map((image, index) => {
                    const galleryDescriptor = galleryDescriptors[index];
                    if (
                      !galleryDescriptor ||
                      galleryDescriptor.sourceMessageId !== retryPayload.asset!.sourceMessageId
                    ) {
                      return image;
                    }

                    return resolveRenderableImageUrl(retryPayload.asset!, image) ?? image;
                  }),
                );
                setActiveAssetId(retryPayload.asset.id);

                const descriptor = descriptorByImageSrc.get(previewImage ?? '') ?? activeDescriptor;
                if (descriptor?.sourceMessageId === retryPayload.asset.sourceMessageId) {
                  setPreviewImage(resolveRenderableImageUrl(retryPayload.asset, descriptor.sourceUrl));
                }

                pushImageFeedback(retryPayload.asset.id, {
                  kind: 'success',
                  message: options.successMessage,
                });

                setStatusMessage(options.successMessage);
                return retryPayload.asset;
              }

              setAssetsBySourceMessageId((previous) => ({
                ...previous,
                [refreshedAsset.sourceMessageId]: refreshedAsset,
              }));
              setGalleryImages((previous) =>
                previous.map((image, index) => {
                  const galleryDescriptor = galleryDescriptors[index];
                  if (!galleryDescriptor || galleryDescriptor.sourceMessageId !== refreshedAsset.sourceMessageId) {
                    return image;
                  }

                  return resolveRenderableImageUrl(refreshedAsset, image) ?? image;
                }),
              );
              setActiveAssetId(refreshedAsset.id);

              const descriptor = descriptorByImageSrc.get(previewImage ?? '') ?? activeDescriptor;
              if (descriptor?.sourceMessageId === refreshedAsset.sourceMessageId) {
                setPreviewImage(resolveRenderableImageUrl(refreshedAsset, descriptor.sourceUrl));
              }

              const reloadedMessage = 'Image state updated. Please retry the action once.';
              setErrorMessage(reloadedMessage);

              pushImageFeedback(refreshedAsset.id, {
                kind: 'error',
                message: reloadedMessage,
              });

              throw new Error(reloadedMessage);
            }
          }

          throw new Error(payload?.error || 'Image editor action failed.');
        }

        const payload = (await response.json()) as { asset?: EditorAssetSummary };
        if (!payload.asset) {
          throw new Error('Image editor action response is missing updated asset state.');
        }

        setAssetsBySourceMessageId((previous) => ({
          ...previous,
          [payload.asset!.sourceMessageId]: payload.asset!,
        }));
        setGalleryImages((previous) =>
          previous.map((image, index) => {
            const galleryDescriptor = galleryDescriptors[index];
            if (!galleryDescriptor || galleryDescriptor.sourceMessageId !== payload.asset!.sourceMessageId) {
              return image;
            }

            return resolveRenderableImageUrl(payload.asset!, image) ?? image;
          }),
        );
        setActiveAssetId(payload.asset.id);

        const descriptor = descriptorByImageSrc.get(previewImage ?? '') ?? activeDescriptor;
        if (descriptor?.sourceMessageId === payload.asset.sourceMessageId) {
          setPreviewImage(resolveRenderableImageUrl(payload.asset, descriptor.sourceUrl));
        }

        pushImageFeedback(payload.asset.id, {
          kind: 'success',
          message: options.successMessage,
        });

        setStatusMessage(options.successMessage);
        return payload.asset;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Image editor action failed.';
        setErrorMessage(message);
        pushImageFeedback(targetAsset.id, {
          kind: 'error',
          message,
        });
        setStatusMessage('');
        throw error;
      } finally {
        setIsProcessing(false);
        setProcessingScope('global');
      }
    },
    [
      activeAsset,
      activeDescriptor,
      clearImageFeedback,
      descriptorByImageSrc,
      ensureAssetReady,
      galleryDescriptors,
      previewImage,
      pushImageFeedback,
    ],
  );

  const handleUndoRedo = useCallback(
    async (direction: ActionDirection, imageSrc?: string, preferredAssetId?: string | null) => {
      const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
      if (!targetAsset) {
        setErrorMessage('Image asset could not be initialized for editing. Please try again.');
        return;
      }

      setIsProcessing(true);
      setProcessingScope(targetAsset.id);
      clearImageFeedback(targetAsset.id);
      setErrorMessage('');
      setStatusMessage(direction === 'undo' ? 'Undoing...' : 'Redoing...');

      try {
        const response = await fetch('/api/database/image-editor/history', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            assetId: targetAsset.id,
            expectedRevision: targetAsset.currentRevision,
            direction,
          }),
        });

        if (!response.ok) {
          const payload = safeJsonParse<{ error?: string }>(await response.text());
          if (payload?.error && isRevisionConflictErrorMessage(payload.error)) {
            const refreshedAsset = await ensureAssetReady(imageSrc, targetAsset.id);
            if (refreshedAsset) {
              setAssetsBySourceMessageId((previous) => ({
                ...previous,
                [refreshedAsset.sourceMessageId]: refreshedAsset,
              }));
              setGalleryImages((previous) =>
                previous.map((image, index) => {
                  const galleryDescriptor = galleryDescriptors[index];
                  if (!galleryDescriptor || galleryDescriptor.sourceMessageId !== refreshedAsset.sourceMessageId) {
                    return image;
                  }

                  return resolveRenderableImageUrl(refreshedAsset, image) ?? image;
                }),
              );
              setActiveAssetId(refreshedAsset.id);
              const descriptor = descriptorByImageSrc.get(previewImage ?? '') ?? activeDescriptor;
              if (previewImage && descriptor?.sourceMessageId === refreshedAsset.sourceMessageId) {
                setPreviewImage(resolveRenderableImageUrl(refreshedAsset, descriptor.sourceUrl));
              }
            }
          }

          throw new Error(payload?.error || 'Failed to update image history state.');
        }

        const payload = (await response.json()) as { asset?: EditorAssetSummary };
        if (!payload.asset) {
          throw new Error('History response missing updated asset state.');
        }

        setAssetsBySourceMessageId((previous) => ({
          ...previous,
          [payload.asset!.sourceMessageId]: payload.asset!,
        }));
        setGalleryImages((previous) =>
          previous.map((image, index) => {
            const galleryDescriptor = galleryDescriptors[index];
            if (!galleryDescriptor || galleryDescriptor.sourceMessageId !== payload.asset!.sourceMessageId) {
              return image;
            }

            return resolveRenderableImageUrl(payload.asset!, image) ?? image;
          }),
        );
        setActiveAssetId(payload.asset.id);

        const descriptor = descriptorByImageSrc.get(previewImage ?? '') ?? activeDescriptor;
        if (previewImage && descriptor?.sourceMessageId === payload.asset.sourceMessageId) {
          setPreviewImage(resolveRenderableImageUrl(payload.asset, descriptor.sourceUrl));
        }

        pushImageFeedback(payload.asset.id, {
          kind: 'success',
          message: direction === 'undo' ? 'Undo applied.' : 'Redo applied.',
        });

        setStatusMessage(direction === 'undo' ? 'Undo applied.' : 'Redo applied.');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to update image history state.';
        setErrorMessage(message);
        pushImageFeedback(targetAsset.id, {
          kind: 'error',
          message,
        });
      } finally {
        setIsProcessing(false);
        setProcessingScope('global');
      }
    },
    [
      activeDescriptor,
      clearImageFeedback,
      descriptorByImageSrc,
      ensureAssetReady,
      galleryDescriptors,
      previewImage,
      pushImageFeedback,
    ],
  );

  const handleImageDragStart = useCallback(
    (index: number) => {
      if (isTouchDevice) return;
      setOpenDropdown(null);
      setDraggedImageIndex(index);
      setDropTargetIndex(index);
    },
    [isTouchDevice],
  );

  const handleImageDropAt = useCallback(
    (targetIndex: number) => {
      if (draggedImageIndex === null || draggedImageIndex === targetIndex) {
        resetDragState();
        return;
      }

      setGalleryImages((prev) => {
        const reordered = [...prev];
        const [movedImage] = reordered.splice(draggedImageIndex, 1);
        reordered.splice(targetIndex, 0, movedImage);
        return reordered;
      });

      setGalleryDescriptors((prev) => {
        const reordered = [...prev];
        const [moved] = reordered.splice(draggedImageIndex, 1);
        reordered.splice(targetIndex, 0, moved);
        return reordered;
      });

      resetDragState();
    },
    [draggedImageIndex, resetDragState],
  );

  const handleImageDropToEnd = useCallback(() => {
    if (isTouchDevice || draggedImageIndex === null) {
      return;
    }

    setGalleryImages((prev) => {
      const reordered = [...prev];
      const [movedImage] = reordered.splice(draggedImageIndex, 1);
      reordered.push(movedImage);
      return reordered;
    });

    setGalleryDescriptors((prev) => {
      const reordered = [...prev];
      const [moved] = reordered.splice(draggedImageIndex, 1);
      reordered.push(moved);
      return reordered;
    });

    resetDragState();
  }, [draggedImageIndex, isTouchDevice, resetDragState]);

  const handleImageDragEnd = useCallback(() => {
    window.setTimeout(() => {
      resetDragState();
    }, 0);
  }, [resetDragState]);

  const openImagePreview = useCallback(
    (image: string) => {
      setOpenDropdown(null);
      setErrorMessage('');

      const descriptor = descriptorByImageSrc.get(image);
      if (descriptor) {
        const asset = assetsBySourceMessageId[descriptor.sourceMessageId];
        if (asset) {
          setActiveAssetId(asset.id);
          setPreviewImage(resolveRenderableImageUrl(asset, descriptor.sourceUrl));
          return;
        }
      }

      setActiveAssetId(null);
    },
    [assetsBySourceMessageId, descriptorByImageSrc],
  );

  const closeImagePreview = useCallback(() => {
    setOpenDropdown(null);
    setPreviewImage(null);
    setCropDialog(null);
    setInlineCropByImageSrc({});
    setCropDragging(null);
  }, []);

  const undoDeletedImage = useCallback(async () => {
    if (!pendingDeleteUndo || !conversationId) {
      return;
    }

    clearDeleteUndoTimer();

    setIsBootstrapping(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/database/image-editor/bootstrap', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          conversationId,
          images: [pendingDeleteUndo.descriptor],
          restoreDeleted: true,
        }),
      });

      if (!response.ok) {
        const payload = safeJsonParse<{ error?: string }>(await response.text());
        throw new Error(payload?.error || 'Failed to restore deleted image.');
      }

      const payload = (await response.json()) as { assets?: EditorAssetSummary[] };
      const restoredAsset = Array.isArray(payload.assets) ? payload.assets[0] : null;
      if (!restoredAsset) {
        throw new Error('Restore response is missing image asset state.');
      }

      setAssetsBySourceMessageId((previous) => ({
        ...previous,
        [restoredAsset.sourceMessageId]: restoredAsset,
      }));

      setGalleryDescriptors((prev) => {
        const exists = prev.some((entry) => entry.sourceMessageId === pendingDeleteUndo.sourceMessageId);
        if (exists) {
          return prev;
        }

        const next = [...prev];
        const insertIndex = Math.max(0, Math.min(pendingDeleteUndo.galleryIndex, next.length));
        next.splice(insertIndex, 0, pendingDeleteUndo.descriptor);
        return next;
      });

      setGalleryImages((prev) => {
        const descriptorSet = new Set(galleryDescriptors.map((entry) => entry.sourceMessageId));
        if (descriptorSet.has(pendingDeleteUndo.sourceMessageId)) {
          return prev;
        }

        const next = [...prev];
        const insertIndex = Math.max(0, Math.min(pendingDeleteUndo.galleryIndex, next.length));
        next.splice(insertIndex, 0, pendingDeleteUndo.galleryImage);
        return next;
      });

      if (pendingDeleteUndo.wasPreviewOpen) {
        setActiveAssetId(restoredAsset.id);
        setPreviewImage(resolveRenderableImageUrl(restoredAsset, pendingDeleteUndo.descriptor.sourceUrl));
      }

      setPendingDeleteUndo(null);
      setStatusMessage('Delete undone.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to undo delete.';
      setErrorMessage(message);
    } finally {
      setIsBootstrapping(false);
    }
  }, [clearDeleteUndoTimer, conversationId, galleryDescriptors, pendingDeleteUndo]);

  const handleDeleteAsset = useCallback(
    async (imageSrc?: string, preferredAssetId?: string | null) => {
      const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
      if (!targetAsset) {
        setErrorMessage('Image asset could not be initialized for editing. Please try again.');
        return;
      }

      const isConfirmed = window.confirm(
        'Delete this image? You can undo this action for a few seconds after deletion.',
      );
      if (!isConfirmed) {
        return;
      }

      const descriptor = galleryDescriptors.find(
        (entry) => entry.sourceMessageId === targetAsset.sourceMessageId,
      );
      if (!descriptor) {
        setErrorMessage('Delete target could not be resolved. Please refresh and try again.');
        return;
      }

      const galleryIndex = galleryDescriptors.findIndex(
        (entry) => entry.sourceMessageId === targetAsset.sourceMessageId,
      );
      const safeIndex = galleryIndex >= 0 ? galleryIndex : 0;
      const galleryImageAtIndex = galleryImages[safeIndex] ?? descriptor.sourceUrl;
      const wasPreviewOpen = Boolean(
        previewImage && descriptorByImageSrc.get(previewImage)?.sourceMessageId === targetAsset.sourceMessageId,
      );

      setIsProcessing(true);
      setProcessingScope(targetAsset.id);
      clearImageFeedback(targetAsset.id);
      setErrorMessage('');

      try {
        const response = await fetch('/api/database/image-editor/delete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            assetId: targetAsset.id,
            expectedRevision: targetAsset.currentRevision,
          }),
        });

        if (!response.ok) {
          const payload = safeJsonParse<{ error?: string }>(await response.text());
          throw new Error(payload?.error || 'Failed to delete image asset.');
        }

        setAssetsBySourceMessageId((prev) => {
          const next = { ...prev };
          delete next[targetAsset.sourceMessageId];
          return next;
        });

        const remainingPairs = galleryDescriptors
          .map((descriptor, index) => ({
            descriptor,
            image: galleryImages[index] ?? descriptor.sourceUrl,
          }))
          .filter(({ descriptor }) => descriptor.sourceMessageId !== targetAsset.sourceMessageId);

        setGalleryDescriptors(remainingPairs.map(({ descriptor }) => descriptor));
        setGalleryImages(remainingPairs.map(({ image }) => image));

        setInlineCropByImageSrc((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((key) => {
            const descriptor = descriptorByImageSrc.get(key);
            if (descriptor?.sourceMessageId === targetAsset.sourceMessageId) {
              delete next[key];
            }
          });
          return next;
        });

        if (activeAssetId === targetAsset.id) {
          setActiveAssetId(null);
        }

        if (previewImage) {
          const descriptor = descriptorByImageSrc.get(previewImage);
          if (descriptor?.sourceMessageId === targetAsset.sourceMessageId) {
            setPreviewImage(null);
          }
        }

        clearDeleteUndoTimer();
        setPendingDeleteUndo({
          sourceMessageId: targetAsset.sourceMessageId,
          descriptor,
          galleryImage: galleryImageAtIndex,
          galleryIndex: safeIndex,
          wasPreviewOpen,
        });
        deleteUndoTimerRef.current = window.setTimeout(() => {
          setPendingDeleteUndo(null);
          deleteUndoTimerRef.current = null;
        }, 7000);

        setStatusMessage('Image deleted. Undo available.');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to delete image asset.';
        setErrorMessage(message);
        pushImageFeedback(targetAsset.id, {
          kind: 'error',
          message,
        });
      } finally {
        setIsProcessing(false);
        setProcessingScope('global');
      }
    },
    [
      activeAssetId,
      clearDeleteUndoTimer,
      clearImageFeedback,
      descriptorByImageSrc,
      ensureAssetReady,
      galleryDescriptors,
      galleryImages,
      pushImageFeedback,
      previewImage,
    ],
  );

  const toggleDropdown = useCallback((toolId: DropdownToolId, imageSrc: string, contextKey: string) => {
    setOpenDropdown((current) => {
      if (
        current &&
        current.toolId === toolId &&
        current.imageSrc === imageSrc &&
        current.contextKey === contextKey
      ) {
        return null;
      }

      return { toolId, imageSrc, contextKey };
    });
  }, []);

  const handleDownloadFormatSelect = useCallback(
    async (imageSrc: string, formatId: DownloadFormatId, preferredAssetId?: string | null) => {
      setOpenDropdown(null);
      const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
      if (!targetAsset) {
        setErrorMessage('Image asset could not be initialized for editing. Please try again.');
        return;
      }

      setAssetsBySourceMessageId((previous) => {
        const current = previous[targetAsset.sourceMessageId];
        if (!current) {
          return previous;
        }

        return {
          ...previous,
          [targetAsset.sourceMessageId]: {
            ...current,
            selectedFormat: formatId,
          },
        };
      });

      const message =
        formatId === 'pdf'
          ? 'Download format set to PDF (export only).'
          : `Download format set to ${formatId.toUpperCase()}.`;

      setStatusMessage(message);
      pushImageFeedback(targetAsset.id, {
        kind: 'success',
        message,
      });
    },
    [ensureAssetReady, pushImageFeedback],
  );

  const handleDimensionPresetSelect = useCallback(
    async (imageSrc: string, presetId: DimensionPresetId, preferredAssetId?: string | null) => {
      setOpenDropdown(null);

      const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
      if (!targetAsset) {
        setErrorMessage('Image asset could not be initialized for editing. Please try again.');
        return;
      }

      try {
        await executeAssetAction({
          asset: targetAsset,
          actionType: 'dimensions',
          preferences: {
            selectedDimensionPreset: presetId,
          },
          successMessage: 'Dimensions updated.',
        });
      } catch {
        return;
      }
    },
    [ensureAssetReady, executeAssetAction],
  );

  const handleSizePresetSelect = useCallback(
    async (imageSrc: string, presetId: SizePresetId, preferredAssetId?: string | null) => {
      setOpenDropdown(null);

      const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
      if (!targetAsset) {
        setErrorMessage('Image asset could not be initialized for editing. Please try again.');
        return;
      }

      try {
        await executeAssetAction({
          asset: targetAsset,
          actionType: 'size',
          preferences: {
            selectedSizePreset: presetId,
          },
          successMessage: 'Size preset updated.',
        });
      } catch {
        return;
      }
    },
    [ensureAssetReady, executeAssetAction],
  );

  const performDownload = useCallback(async (imageSrc?: string, preferredAssetId?: string | null) => {
    const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
    if (!targetAsset) {
      setErrorMessage('Image asset could not be initialized for editing. Please try again.');
      return;
    }

    const requestedFormat = targetAsset.selectedFormat ?? 'png';

    const fileName = buildPositionedImageFileName(
      targetAsset.sourceMessageId,
      galleryDescriptors,
      requestedFormat,
    );

    try {
      const exportUrl = `/api/database/image-editor/export?assetId=${encodeURIComponent(
        targetAsset.id,
      )}&format=${encodeURIComponent(requestedFormat)}`;
      const response = await fetch(exportUrl, {
        method: 'GET',
        cache: 'no-store',
      });

      if (!response.ok) {
        const payload = safeJsonParse<{ error?: string }>(await response.text());
        throw new Error(payload?.error || 'Failed to download image.');
      }

      const blob = await response.blob();
      await downloadBlobToDevice(blob, fileName);

      setStatusMessage('Downloaded.');
      pushImageFeedback(targetAsset.id, {
        kind: 'success',
        message: 'Downloaded.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to download image.';
      setErrorMessage(message);
      pushImageFeedback(targetAsset.id, {
        kind: 'error',
        message,
      });
    }
  }, [ensureAssetReady, galleryDescriptors, pushImageFeedback]);

  const performCopy = useCallback(async (imageSrc?: string, preferredAssetId?: string | null) => {
    const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
    if (!targetAsset) {
      setErrorMessage('Image asset could not be initialized for editing. Please try again.');
      return;
    }

    const selectedFormat = targetAsset.selectedFormat ?? 'png';
    const requestedFormat: DownloadFormatId = selectedFormat === 'pdf' ? 'png' : selectedFormat;
    const desiredFileName = buildPositionedImageFileName(
      targetAsset.sourceMessageId,
      galleryDescriptors,
      selectedFormat,
    );
    const clipboardSafeName = buildPositionedImageFileName(
      targetAsset.sourceMessageId,
      galleryDescriptors,
      requestedFormat,
    );

    try {
      const response = await fetch('/api/database/image-editor/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          assetId: targetAsset.id,
          format: requestedFormat,
        }),
      });

      if (!response.ok) {
        const payload = safeJsonParse<{ error?: string }>(await response.text());
        throw new Error(payload?.error || 'Failed to prepare copy payload.');
      }

      const blob = await response.blob();

      const copyResult = await copyBlobToClipboard(blob);

      if (!copyResult.usedNativeClipboard) {
        await downloadBlobToDevice(blob, desiredFileName);
      }

      setCopied(true);
      setStatusMessage(copyResult.usedNativeClipboard ? 'Copied' : 'Clipboard is unavailable. File downloaded instead.');
      pushImageFeedback(targetAsset.id, {
        kind: copyResult.usedNativeClipboard ? 'success' : 'error',
        message: copyResult.usedNativeClipboard
          ? `Copied (${clipboardSafeName})`
          : `Clipboard unavailable. Downloaded ${desiredFileName} instead.`,
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to copy image.';
      setErrorMessage(message);
      pushImageFeedback(targetAsset.id, {
        kind: 'error',
        message,
      });
    }
  }, [ensureAssetReady, galleryDescriptors, pushImageFeedback]);

  const buildCenteredInlineCropState = useCallback(
    (asset: EditorAssetSummary, naturalWidth: number, naturalHeight: number): CropDialogState => {
      const initialWidth = Math.max(CROP_MIN_SIZE, Math.floor(naturalWidth));
      const initialHeight = Math.max(CROP_MIN_SIZE, Math.floor(naturalHeight));

      return {
        assetId: asset.id,
        imageUrl: asset.currentVersion.viewUrl,
        naturalWidth,
        naturalHeight,
        rotateDeg: 0,
        cropRect: {
          x: 0,
          y: 0,
          width: initialWidth,
          height: initialHeight,
        },
      };
    },
    [],
  );

  const startCropDialog = useCallback(async (imageSrc?: string, preferredAssetId?: string | null) => {
    const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
    if (!targetAsset) {
      setErrorMessage('Image asset could not be initialized for editing. Please try again.');
      return;
    }

    if (!imageSrc) {
      setErrorMessage('Unable to open crop editor for this image.');
      return;
    }

    const image = new window.Image();
    image.onload = () => {
      const nextCrop = buildCenteredInlineCropState(targetAsset, image.naturalWidth, image.naturalHeight);

      setInlineCropByImageSrc((previous) => ({
        ...previous,
        [imageSrc]: nextCrop,
      }));
    };
    image.onerror = () => {
      setErrorMessage('Failed to load image for crop mode.');
    };
    image.src = resolveRenderableImageUrl(targetAsset, imageSrc) ?? imageSrc;
  }, [buildCenteredInlineCropState, ensureAssetReady]);

  const applyInlineCrop = useCallback(
    async (imageSrc: string) => {
      const inlineCrop = inlineCropByImageSrc[imageSrc];
      if (!inlineCrop) {
        return;
      }

      const targetAsset = resolveAssetByImageSrc(imageSrc);
      if (!targetAsset || targetAsset.id !== inlineCrop.assetId) {
        setErrorMessage('Crop session is stale. Reopen crop mode and try again.');
        return;
      }

      try {
        await executeAssetAction({
          asset: targetAsset,
          actionType: 'crop',
          payload: {
            cropRect: inlineCrop.cropRect,
            rotateDeg: inlineCrop.rotateDeg,
          },
          successMessage: 'Crop applied.',
        });
      } catch {
        return;
      }

      setInlineCropByImageSrc((previous) => {
        const next = { ...previous };
        delete next[imageSrc];
        return next;
      });
    },
    [executeAssetAction, inlineCropByImageSrc, resolveAssetByImageSrc],
  );

  const cancelInlineCrop = useCallback((imageSrc: string) => {
    setInlineCropByImageSrc((previous) => {
      const next = { ...previous };
      delete next[imageSrc];
      return next;
    });
    setCropDragging(null);
  }, []);

  const rotateInlineCrop = useCallback(
    (imageSrc: string, deg: number) => {
      setInlineCropByImageSrc((current) => {
        const inlineCrop = current[imageSrc];
        if (!inlineCrop) {
          return current;
        }

        return {
          ...current,
          [imageSrc]: {
            ...inlineCrop,
            rotateDeg: normalizeRotationDeg(inlineCrop.rotateDeg + deg),
          },
        };
      });
    },
    [],
  );

  const applyCrop = useCallback(async () => {
    if (!cropDialog) {
      return;
    }

    const targetAsset = resolveAssetByImageSrc(cropDialog.imageUrl);
    if (!targetAsset || targetAsset.id !== cropDialog.assetId) {
      setErrorMessage('Crop session is stale. Reopen crop mode and try again.');
      return;
    }

    try {
      await executeAssetAction({
        asset: targetAsset,
        actionType: 'crop',
        payload: {
          cropRect: cropDialog.cropRect,
          rotateDeg: cropDialog.rotateDeg,
        },
        successMessage: 'Crop applied.',
      });
    } catch {
      return;
    }

    setCropDialog(null);
  }, [cropDialog, executeAssetAction, resolveAssetByImageSrc]);

  const rotateCrop = useCallback((deg: number) => {
    setCropDialog((current) => {
      if (!current) {
        return current;
      }

      const next = ((current.rotateDeg + deg) % 360 + 360) % 360;
      return {
        ...current,
        rotateDeg: next,
      };
    });
  }, []);

  const closeCropDialog = useCallback(() => {
    setCropDialog(null);
    setCropDragging(null);
  }, []);

  const onCropPointerDown = useCallback(
    (
      event: React.PointerEvent<HTMLDivElement>,
      handle:
        | 'move'
        | 'n'
        | 's'
        | 'e'
        | 'w'
        | 'ne'
        | 'nw'
        | 'se'
        | 'sw',
    ) => {
      if (!cropDialog) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      (event.target as HTMLElement).setPointerCapture(event.pointerId);

      setCropDragging({
        handle,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startRect: { ...cropDialog.cropRect },
      });
    },
    [cropDialog],
  );

  const onCropPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!cropDialog || !cropDragging || cropDragging.pointerId !== event.pointerId) {
        return;
      }

      const imageEl = cropImageRef.current;
      if (!imageEl) {
        return;
      }

      const rect = imageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      const scaleX = cropDialog.naturalWidth / rect.width;
      const scaleY = cropDialog.naturalHeight / rect.height;

      const deltaX = (event.clientX - cropDragging.startX) * scaleX;
      const deltaY = (event.clientY - cropDragging.startY) * scaleY;
      const rotatedDelta = transformCropDeltaForRotation(deltaX, deltaY, cropDialog.rotateDeg);

      const start = cropDragging.startRect;
      let next: CropRect = { ...start };

      const updateEast = cropDragging.handle.includes('e');
      const updateWest = cropDragging.handle.includes('w');
      const updateNorth = cropDragging.handle.includes('n');
      const updateSouth = cropDragging.handle.includes('s');

      if (cropDragging.handle === 'move') {
        next.x = clamp(start.x + rotatedDelta.deltaX, 0, cropDialog.naturalWidth - start.width);
        next.y = clamp(start.y + rotatedDelta.deltaY, 0, cropDialog.naturalHeight - start.height);
      } else {
        if (updateEast) {
          next.width = clamp(start.width + rotatedDelta.deltaX, CROP_MIN_SIZE, cropDialog.naturalWidth - start.x);
        }

        if (updateSouth) {
          next.height = clamp(start.height + rotatedDelta.deltaY, CROP_MIN_SIZE, cropDialog.naturalHeight - start.y);
        }

        if (updateWest) {
          const nextX = clamp(start.x + rotatedDelta.deltaX, 0, start.x + start.width - CROP_MIN_SIZE);
          const deltaApplied = start.x - nextX;
          next.x = nextX;
          next.width = clamp(start.width + deltaApplied, CROP_MIN_SIZE, cropDialog.naturalWidth - nextX);
        }

        if (updateNorth) {
          const nextY = clamp(start.y + rotatedDelta.deltaY, 0, start.y + start.height - CROP_MIN_SIZE);
          const deltaApplied = start.y - nextY;
          next.y = nextY;
          next.height = clamp(start.height + deltaApplied, CROP_MIN_SIZE, cropDialog.naturalHeight - nextY);
        }
      }

      setCropDialog((current) => (current ? { ...current, cropRect: next } : current));
    },
    [cropDialog, cropDragging],
  );

  const onCropPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!cropDragging || cropDragging.pointerId !== event.pointerId) {
      return;
    }

    try {
      (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }

    setCropDragging(null);
  }, [cropDragging]);

  const handleImageToolAction = useCallback(
    async (
      toolId: PreviewToolId,
      imageSrc: string,
      contextKey: string,
      preferredAssetId?: string | null,
    ) => {
      if (isDropdownToolId(toolId)) {
        toggleDropdown(toolId, imageSrc, contextKey);
        return;
      }

      if (toolId === 'undo') {
        await handleUndoRedo('undo', imageSrc, preferredAssetId);
        return;
      }

      if (toolId === 'redo') {
        await handleUndoRedo('redo', imageSrc, preferredAssetId);
        return;
      }

      if (toolId === 'crop') {
        await startCropDialog(imageSrc, preferredAssetId);
        return;
      }

      if (toolId === 'copy') {
        await performCopy(imageSrc, preferredAssetId);
        return;
      }

      if (toolId === 'delete') {
        await handleDeleteAsset(imageSrc, preferredAssetId);
        return;
      }

      if (toolId === 'download') {
        await performDownload(imageSrc, preferredAssetId);
        return;
      }

      const mappedAction = toolActionType(toolId);
      if (!mappedAction) {
        return;
      }

      const targetAsset = await ensureAssetReady(imageSrc, preferredAssetId);
      if (!targetAsset) {
        pushImageFeedback(preferredAssetId ?? '', {
          kind: 'error',
          message: 'Image asset could not be initialized for editing. Please try again.',
        });
        return;
      }

      try {
        await executeAssetAction({
          asset: targetAsset,
          actionType: mappedAction,
          successMessage:
            mappedAction === 'remove-background'
              ? 'Background removed.'
              : mappedAction === 'scanner-enhance'
                ? 'Image enhanced.'
                : 'Action completed.',
        });
      } catch {
        return;
      }
    },
    [
      executeAssetAction,
      handleUndoRedo,
      performCopy,
      performDownload,
      ensureAssetReady,
      handleDeleteAsset,
      pushImageFeedback,
      startCropDialog,
      toggleDropdown,
    ],
  );

  const editableCopyAssetIds = useMemo(() => {
    const bySource = new Map<string, EditorAssetSummary>();

    Object.values(assetsBySourceMessageId).forEach((asset) => {
      const current = bySource.get(asset.sourceMessageId);
      if (!current || asset.currentVersionIndex > current.currentVersionIndex) {
        bySource.set(asset.sourceMessageId, asset);
      }
    });

    return new Set<string>(Array.from(bySource.values()).map((asset) => asset.id));
  }, [assetsBySourceMessageId]);

  const renderToolDropdown = (
    toolId: DropdownToolId,
    imageSrc: string,
    contextKey: string,
    preferredAssetId?: string | null,
  ): ReactNode => {
    if (
      !openDropdown ||
      openDropdown.toolId !== toolId ||
      openDropdown.imageSrc !== imageSrc ||
      openDropdown.contextKey !== contextKey
    ) {
      return null;
    }

    const baseDropdownClass =
      'absolute right-0 top-full z-30 mt-2 min-w-[160px] overflow-hidden rounded-lg border border-slate-200 bg-white/95 p-0.5 shadow-lg backdrop-blur';

    if (toolId === 'dimensions') {
      return (
        <div className={baseDropdownClass} onClick={(event) => event.stopPropagation()}>
          {DIMENSION_PRESETS.map((preset) => {
            const targetAsset = resolveAssetTarget(imageSrc, preferredAssetId);
            const selectedId = targetAsset?.selectedDimensionPreset ?? 'original';
            const isSelected = selectedId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    void handleDimensionPresetSelect(imageSrc, preset.id, preferredAssetId);
                  }}
                className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-nova-cyan/15 text-nova-cyan'
                    : 'text-slate-700 hover:bg-slate-100/60'
                }`}
              >
                <span>{preset.label}</span>
                {isSelected && <Check className="h-3 w-3 text-nova-cyan" />}
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <div className={baseDropdownClass} onClick={(event) => event.stopPropagation()}>
        {SIZE_PRESETS.map((preset) => {
          const targetAsset = resolveAssetTarget(imageSrc, preferredAssetId);
          const selectedId = targetAsset?.selectedSizePreset ?? 'original';
          const isSelected = selectedId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void handleSizePresetSelect(imageSrc, preset.id, preferredAssetId);
              }}
              className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs font-medium transition-colors ${
                isSelected
                  ? 'bg-nova-cyan/15 text-nova-cyan'
                  : 'text-slate-700 hover:bg-slate-100/60'
              }`}
            >
              <span>{preset.label}</span>
              {isSelected && <Check className="h-3 w-3 text-nova-cyan" />}
            </button>
          );
        })}
      </div>
    );
  };

  const handlePreviewToolClick = async (toolId: PreviewToolId) => {
    if (!previewImage) return;
    await handleImageToolAction(toolId, previewImage, PREVIEW_TOOLBAR_CONTEXT_KEY, activeAsset?.id ?? null);
  };

  const isToolHighlighted = (toolId: PreviewToolId, imageSrc: string, contextKey: string) => {
    if (!openDropdown) {
      return false;
    }

    return (
      openDropdown.toolId === toolId &&
      openDropdown.imageSrc === imageSrc &&
      openDropdown.contextKey === contextKey
    );
  };

  const cropOverlayStyle = useMemo(() => {
    if (!cropDialog || !cropImageRef.current) {
      return null;
    }

    const imageRect = cropImageRef.current.getBoundingClientRect();
    const containerRect = cropImageContainerRef.current?.getBoundingClientRect();
    if (!containerRect || imageRect.width <= 0 || imageRect.height <= 0) {
      return null;
    }

    const displayCropRect = rotateCropRectForDisplay(
      cropDialog.cropRect,
      cropDialog.naturalWidth,
      cropDialog.naturalHeight,
      cropDialog.rotateDeg,
    );
    const displayDimensions = getDisplayCropDimensions(
      cropDialog.naturalWidth,
      cropDialog.naturalHeight,
      cropDialog.rotateDeg,
    );
    const scaleX = imageRect.width / displayDimensions.width;
    const scaleY = imageRect.height / displayDimensions.height;

    return {
      left: imageRect.left - containerRect.left + displayCropRect.x * scaleX,
      top: imageRect.top - containerRect.top + displayCropRect.y * scaleY,
      width: displayCropRect.width * scaleX,
      height: displayCropRect.height * scaleY,
    };
  }, [cropDialog, cropLayoutTick]);

  return (
    <>
      <div className="rounded-lg bg-white p-2 sm:p-3">
        <div
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3"
          onDragOver={(event) => {
            if (isTouchDevice) return;
            event.preventDefault();
          }}
          onDrop={(event) => {
            if (isTouchDevice) return;
            event.preventDefault();
            event.stopPropagation();
            handleImageDropToEnd();
          }}
        >
          {galleryImages.length > 0 ? (
            galleryImages.map((image, index) => {
              const sourceMessageId = galleryDescriptors[index]?.sourceMessageId || '';
              const asset = assetsBySourceMessageId[sourceMessageId];
              const renderedSrc = resolveRenderableImageUrl(asset, image) ?? image;
              const effectiveAsset = asset && editableCopyAssetIds.has(asset.id) ? asset : undefined;

              return (
                <ImageCard
                  key={`image-${index}-${image}`}
                  src={renderedSrc}
                  alt={`Document Image ${index + 1}`}
                  preferredAssetId={effectiveAsset?.id ?? null}
                  isProcessing={Boolean(isProcessing && effectiveAsset && processingScope === effectiveAsset.id)}
                  feedback={effectiveAsset ? imageFeedbackByAssetId[effectiveAsset.id] ?? null : null}
                  canUndo={Boolean(effectiveAsset?.canUndo)}
                  canRedo={Boolean(effectiveAsset?.canRedo)}
                  selectedFormat={effectiveAsset?.selectedFormat ?? 'png'}
                  isDragged={draggedImageIndex === index}
                  isDropTarget={dropTargetIndex === index && draggedImageIndex !== index}
                  canDrag={!isTouchDevice}
                  showToolsOnHover={!isTouchDevice}
                  hideEditorTools={isAnyInlineCropEditing && !(effectiveAsset && inlineCropByImageSrc[renderedSrc])}
                  toolbarContextKey={`gallery-card-${index}-${image}`}
                  onToolAction={handleImageToolAction}
                  onFormatSelect={handleDownloadFormatSelect}
                  inlineCrop={effectiveAsset ? inlineCropByImageSrc[renderedSrc] ?? null : null}
                  onInlineCropChange={(next: CropDialogState) => {
                    setInlineCropByImageSrc((previous) => ({
                      ...previous,
                      [renderedSrc]: next,
                    }));
                  }}
                  onInlineCropCancel={() => cancelInlineCrop(renderedSrc)}
                  onInlineCropSave={() => {
                    void applyInlineCrop(renderedSrc);
                  }}
                  onInlineCropRotate={(deg: number) => {
                    rotateInlineCrop(renderedSrc, deg);
                  }}
                  renderToolDropdown={renderToolDropdown}
                  isToolHighlighted={isToolHighlighted}
                  onDragStart={() => handleImageDragStart(index)}
                  onDragEnd={handleImageDragEnd}
                  onDragOver={(event) => {
                    if (isTouchDevice) return;
                    event.preventDefault();
                    event.stopPropagation();
                    setDropTargetIndex(index);
                  }}
                  onDrop={(event) => {
                    if (isTouchDevice) return;
                    event.preventDefault();
                    event.stopPropagation();
                    handleImageDropAt(index);
                  }}
                />
              );
            })
          ) : (
            <div className="col-span-full py-8 text-center text-gray-400">
              <p className="text-sm">No images yet</p>
            </div>
          )}
        </div>
      </div>

      {pendingDeleteUndo ? (
        <div className="fixed bottom-4 left-1/2 z-[60] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-white shadow-xl">
            Image deleted.
            <button
              type="button"
              onClick={() => {
                void undoDeletedImage();
              }}
              className="rounded border border-white/25 bg-white/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white hover:bg-white/20"
            >
              Undo
            </button>
          </div>
        </div>
      ) : null}

      {cropDialog ? (
        <div className="fixed inset-0 z-50 bg-black/90 p-4 flex flex-col items-center justify-center">
          <div className="w-full max-w-4xl bg-slate-900 rounded-lg overflow-hidden shadow-2xl">
            <div className="bg-slate-800 px-6 py-4 border-b border-slate-700 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-white font-semibold text-lg">Crop Image</h3>
                <p className="text-slate-400 text-sm mt-1">
                  Drag handles to resize crop area. The image stays fixed while the crop frame moves.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => rotateCrop(-90)}
                  className="inline-flex items-center gap-1 rounded bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
                >
                  <RotateCw className="h-4 w-4" />
                  Rotate -90°
                </button>
                <button
                  type="button"
                  onClick={() => rotateCrop(90)}
                  className="inline-flex items-center gap-1 rounded bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
                >
                  <RotateCw className="h-4 w-4" />
                  Rotate +90°
                </button>
              </div>
            </div>

            <div
              ref={cropImageContainerRef}
              className="relative flex items-center justify-center bg-black/40 px-6 py-6"
              onPointerMove={onCropPointerMove}
              onPointerUp={onCropPointerUp}
              onPointerCancel={onCropPointerUp}
            >
              <img
                ref={cropImageRef}
                src={cropDialog.imageUrl}
                alt="Crop Preview"
                className="max-h-[70vh] max-w-full rounded border border-slate-700 object-contain"
                style={{
                  transform: `rotate(${cropDialog.rotateDeg}deg)`,
                  transformOrigin: 'center center',
                }}
                draggable={false}
                onLoad={() => {
                  setCropLayoutTick((value) => value + 1);
                }}
              />

              {cropOverlayStyle ? (
                <div
                  className="absolute border-2 border-nova-cyan/90 bg-nova-cyan/5 cursor-move"
                  style={{
                    left: `${cropOverlayStyle.left}px`,
                    top: `${cropOverlayStyle.top}px`,
                    width: `${cropOverlayStyle.width}px`,
                    height: `${cropOverlayStyle.height}px`,
                  }}
                  onPointerDown={(event) => onCropPointerDown(event, 'move')}
                >
                  {(
                    [
                      { handle: 'nw', className: '-left-2 -top-2 cursor-nwse-resize' },
                      { handle: 'ne', className: '-right-2 -top-2 cursor-nesw-resize' },
                      { handle: 'sw', className: '-left-2 -bottom-2 cursor-nesw-resize' },
                      { handle: 'se', className: '-right-2 -bottom-2 cursor-nwse-resize' },
                      { handle: 'n', className: 'left-1/2 -top-2 -translate-x-1/2 cursor-ns-resize' },
                      { handle: 's', className: 'left-1/2 -bottom-2 -translate-x-1/2 cursor-ns-resize' },
                      { handle: 'e', className: 'top-1/2 -right-2 -translate-y-1/2 cursor-ew-resize' },
                      { handle: 'w', className: 'top-1/2 -left-2 -translate-y-1/2 cursor-ew-resize' },
                    ] as const
                  ).map((entry) => (
                    <div
                      key={entry.handle}
                      className={`absolute h-4 w-4 rounded-full border border-white bg-nova-cyan ${entry.className}`}
                      onPointerDown={(event) =>
                        onCropPointerDown(
                          event,
                          entry.handle as
                            | 'n'
                            | 's'
                            | 'e'
                            | 'w'
                            | 'ne'
                            | 'nw'
                            | 'se'
                            | 'sw',
                        )
                      }
                    />
                  ))}
                </div>
              ) : null}
            </div>

            <div className="bg-slate-800 px-6 py-4 border-t border-slate-700 flex flex-wrap gap-3 justify-end">
              <button
                onClick={closeCropDialog}
                className="px-4 py-2 rounded-lg bg-slate-700 text-white hover:bg-slate-600 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  void applyCrop();
                }}
                className="px-4 py-2 rounded-lg bg-nova-cyan text-white hover:bg-nova-blue transition-colors font-medium"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : previewImage ? (
        <div className="fixed inset-0 z-50 bg-black/90 p-2 sm:p-4" onClick={closeImagePreview}>
          {!isAnyInlineCropEditing ? (
            <div className="pointer-events-none absolute right-2 top-2 z-20 sm:right-3 sm:top-3">
              <div
                className={`pointer-events-auto flex items-center justify-end gap-1 px-0.5 py-0.5 transition-opacity duration-200 flex-wrap ${
                  isTouchDevice ? 'opacity-100' : 'opacity-0 hover:opacity-100'
                }`}
              >
                {PREVIEW_TOOLS.map((tool) => {
                  const isHistoryDisabled =
                    (tool.id === 'undo' && !activeAsset?.canUndo) ||
                    (tool.id === 'redo' && !activeAsset?.canRedo);

                  return (
                    <div key={tool.id} className="relative" data-editor-toolbar-root="true">
                      <button
                        type="button"
                        title={tool.label}
                        onClick={(event) => {
                          event.stopPropagation();
                          void handlePreviewToolClick(tool.id);
                        }}
                        disabled={isProcessing || isHistoryDisabled}
                        className={`inline-flex h-7 w-7 sm:h-8 sm:w-8 lg:h-10 lg:w-10 appearance-none items-center justify-center border-0 bg-white/60 rounded-lg p-0 text-slate-700 shadow-md transition-all ${
                          isToolHighlighted(tool.id, previewImage, PREVIEW_TOOLBAR_CONTEXT_KEY)
                            ? 'scale-110 opacity-100'
                            : 'opacity-90 hover:opacity-100'
                        } ${isProcessing || isHistoryDisabled ? 'cursor-not-allowed opacity-70' : ''}`}
                        aria-label={tool.label}
                  >
                    {tool.id === 'undo' ? (
                      <Undo2 className="h-4 w-4" />
                    ) : tool.id === 'delete' ? (
                      <Trash2 className="h-4 w-4 text-red-600" />
                    ) : tool.id === 'redo' ? (
                      <Redo2 className="h-4 w-4" />
                    ) : (
                          <img
                            src={tool.iconSrc}
                            alt={tool.label}
                            className="h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5 object-contain"
                            draggable={false}
                          />
                        )}
                      </button>
                      {isDropdownToolId(tool.id)
                        ? renderToolDropdown(
                            tool.id,
                            previewImage,
                            PREVIEW_TOOLBAR_CONTEXT_KEY,
                            activeAsset?.id ?? null,
                          )
                        : null}
                    </div>
                  );
                })}
              </div>

              <div className="pointer-events-auto absolute right-2 top-12 flex items-center gap-2">
                {DOWNLOAD_FORMAT_PRESETS.map((format) => (
                  <button
                    key={format.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleDownloadFormatSelect(previewImage, format.id, activeAsset?.id ?? null);
                    }}
                    disabled={isProcessing}
                    className={`min-w-[58px] rounded-md px-2.5 py-1.5 text-base font-medium leading-none transition-colors ${
                      selectedDownloadFormatId === format.id
                        ? 'bg-nova-cyan text-white'
                        : 'bg-white/20 text-white hover:bg-white/30'
                    } ${isProcessing ? 'opacity-70 cursor-not-allowed' : ''}`}
                  >
                    {format.label.toLowerCase()}
                  </button>
                ))}
              </div>

              {copied && <p className="pointer-events-auto mt-3 text-xs text-green-400 font-medium">✓ Copied</p>}
            </div>
          ) : null}

          <button
            onClick={closeImagePreview}
            className="absolute right-3 top-3 z-10 rounded-full bg-black/60 px-3 py-1.5 text-xl font-bold leading-none text-white transition hover:bg-black/80 sm:right-5 sm:top-5"
            aria-label="Close image preview"
          >
            ×
          </button>
          <div
            className={`group flex h-full w-full items-center justify-center ${
              isTouchDevice ? 'pt-16 sm:pt-20' : 'pt-8 sm:pt-10'
            }`}
          >
            <div className="relative" onClick={(event) => event.stopPropagation()}>
              <img
                src={previewImage}
                alt="Preview"
                className="max-h-full max-w-full object-contain"
              />

              {isPreviewProcessing ? (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 backdrop-blur-[1px]">
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-slate-700 shadow-xl">
                    <Loader2 className="h-4 w-4 animate-spin text-nova-cyan" />
                    Processing image...
                  </div>
                </div>
              ) : previewFeedback ? (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/28 backdrop-blur-[1px]">
                  <div
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-xl ${
                      previewFeedback.kind === 'success'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-red-50 text-red-800'
                    }`}
                  >
                    {previewFeedback.kind === 'success' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <span className="inline-block h-2 w-2 rounded-full bg-current" aria-hidden="true" />
                    )}
                    {previewFeedback.message}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ImageCard({
  src,
  alt,
  preferredAssetId = null,
  isProcessing = false,
  feedback = null,
  canUndo = false,
  canRedo = false,
  selectedFormat = 'png',
  inlineCrop = null,
  isDragged = false,
  isDropTarget = false,
  canDrag = true,
  showToolsOnHover = true,
  hideEditorTools = false,
  toolbarContextKey,
  onToolAction,
  onFormatSelect,
  onInlineCropChange,
  onInlineCropCancel,
  onInlineCropSave,
  onInlineCropRotate,
  renderToolDropdown,
  isToolHighlighted,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  src: string;
  alt: string;
  preferredAssetId?: string | null;
  isProcessing?: boolean;
  feedback?: ImageFeedbackState | null;
  canUndo?: boolean;
  canRedo?: boolean;
  selectedFormat?: DownloadFormatId;
  inlineCrop?: CropDialogState | null;
  isDragged?: boolean;
  isDropTarget?: boolean;
  canDrag?: boolean;
  showToolsOnHover?: boolean;
  hideEditorTools?: boolean;
  toolbarContextKey?: string;
  onToolAction?: (
    toolId: PreviewToolId,
    imageSrc: string,
    contextKey: string,
    preferredAssetId?: string | null,
  ) => Promise<void> | void;
  onFormatSelect?: (
    imageSrc: string,
    formatId: DownloadFormatId,
    preferredAssetId?: string | null,
  ) => Promise<void> | void;
  onInlineCropChange?: (next: CropDialogState) => void;
  onInlineCropCancel?: () => void;
  onInlineCropSave?: () => void;
  onInlineCropRotate?: (deg: number) => void;
  renderToolDropdown?: (
    toolId: DropdownToolId,
    imageSrc: string,
    contextKey: string,
    preferredAssetId?: string | null,
  ) => ReactNode;
  isToolHighlighted?: (toolId: PreviewToolId, imageSrc: string, contextKey: string) => boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOver?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: React.DragEvent<HTMLDivElement>) => void;
}) {
  const contextKey = toolbarContextKey ?? `card-${src}`;

  const inlineCropImageContainerRef = useRef<HTMLDivElement | null>(null);
  const inlineCropImageRef = useRef<HTMLImageElement | null>(null);
  const [inlineCropLayoutTick, setInlineCropLayoutTick] = useState(0);
  const [inlineCropDragging, setInlineCropDragging] = useState<
    | {
        handle:
          | 'move'
          | 'n'
          | 's'
          | 'e'
          | 'w'
          | 'ne'
          | 'nw'
          | 'se'
          | 'sw';
        pointerId: number;
        startX: number;
        startY: number;
        startRect: CropRect;
      }
    | null
  >(null);

  useEffect(() => {
    if (!inlineCrop) {
      setInlineCropDragging(null);
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      setInlineCropLayoutTick((value) => value + 1);
    });

    return () => {
      window.cancelAnimationFrame(animationFrame);
    };
  }, [inlineCrop]);

  const inlineCropOverlayStyle = useMemo(() => {
    if (!inlineCrop || !inlineCropImageRef.current) {
      return null;
    }

    const imageRect = inlineCropImageRef.current.getBoundingClientRect();
    const containerRect = inlineCropImageContainerRef.current?.getBoundingClientRect();
    if (!containerRect || imageRect.width <= 0 || imageRect.height <= 0) {
      return null;
    }

    const displayCropRect = rotateCropRectForDisplay(
      inlineCrop.cropRect,
      inlineCrop.naturalWidth,
      inlineCrop.naturalHeight,
      inlineCrop.rotateDeg,
    );
    const displayDimensions = getDisplayCropDimensions(
      inlineCrop.naturalWidth,
      inlineCrop.naturalHeight,
      inlineCrop.rotateDeg,
    );
    const scaleX = imageRect.width / displayDimensions.width;
    const scaleY = imageRect.height / displayDimensions.height;

    return {
      left: imageRect.left - containerRect.left + displayCropRect.x * scaleX,
      top: imageRect.top - containerRect.top + displayCropRect.y * scaleY,
      width: displayCropRect.width * scaleX,
      height: displayCropRect.height * scaleY,
    };
  }, [inlineCrop, inlineCropLayoutTick]);

  const onInlineCropPointerDown = useCallback(
    (
      event: React.PointerEvent<HTMLDivElement>,
      handle:
        | 'move'
        | 'n'
        | 's'
        | 'e'
        | 'w'
        | 'ne'
        | 'nw'
        | 'se'
        | 'sw',
    ) => {
      if (!inlineCrop) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      (event.target as HTMLElement).setPointerCapture(event.pointerId);

      setInlineCropDragging({
        handle,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startRect: { ...inlineCrop.cropRect },
      });
    },
    [inlineCrop],
  );

  const onInlineCropPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!inlineCrop || !inlineCropDragging || inlineCropDragging.pointerId !== event.pointerId) {
        return;
      }

      const imageEl = inlineCropImageRef.current;
      if (!imageEl) {
        return;
      }

      const rect = imageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      const scaleX = inlineCrop.naturalWidth / rect.width;
      const scaleY = inlineCrop.naturalHeight / rect.height;

      const deltaX = (event.clientX - inlineCropDragging.startX) * scaleX;
      const deltaY = (event.clientY - inlineCropDragging.startY) * scaleY;
      const rotatedDelta = transformCropDeltaForRotation(deltaX, deltaY, inlineCrop.rotateDeg);

      const start = inlineCropDragging.startRect;
      let next: CropRect = { ...start };

      const updateEast = inlineCropDragging.handle.includes('e');
      const updateWest = inlineCropDragging.handle.includes('w');
      const updateNorth = inlineCropDragging.handle.includes('n');
      const updateSouth = inlineCropDragging.handle.includes('s');

      if (inlineCropDragging.handle === 'move') {
        next.x = clamp(start.x + rotatedDelta.deltaX, 0, inlineCrop.naturalWidth - start.width);
        next.y = clamp(start.y + rotatedDelta.deltaY, 0, inlineCrop.naturalHeight - start.height);
      } else {
        if (updateEast) {
          next.width = clamp(start.width + rotatedDelta.deltaX, CROP_MIN_SIZE, inlineCrop.naturalWidth - start.x);
        }

        if (updateSouth) {
          next.height = clamp(start.height + rotatedDelta.deltaY, CROP_MIN_SIZE, inlineCrop.naturalHeight - start.y);
        }

        if (updateWest) {
          const nextX = clamp(start.x + rotatedDelta.deltaX, 0, start.x + start.width - CROP_MIN_SIZE);
          const deltaApplied = start.x - nextX;
          next.x = nextX;
          next.width = clamp(start.width + deltaApplied, CROP_MIN_SIZE, inlineCrop.naturalWidth - nextX);
        }

        if (updateNorth) {
          const nextY = clamp(start.y + rotatedDelta.deltaY, 0, start.y + start.height - CROP_MIN_SIZE);
          const deltaApplied = start.y - nextY;
          next.y = nextY;
          next.height = clamp(start.height + deltaApplied, CROP_MIN_SIZE, inlineCrop.naturalHeight - nextY);
        }
      }

      onInlineCropChange?.({
        ...inlineCrop,
        cropRect: next,
      });
    },
    [inlineCrop, inlineCropDragging, onInlineCropChange],
  );

  const onInlineCropPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!inlineCropDragging || inlineCropDragging.pointerId !== event.pointerId) {
      return;
    }

    try {
      (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }

    setInlineCropDragging(null);
  }, [inlineCropDragging]);

  return (
    <div
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragEnd={canDrag ? onDragEnd : undefined}
      onDragOver={canDrag ? onDragOver : undefined}
      onDrop={canDrag ? onDrop : undefined}
      className={`relative group cursor-default bg-white transition-all ${
        isDragged
          ? 'bg-nova-cyan/10 opacity-50'
          : isDropTarget
            ? 'ring-2 ring-nova-cyan/50'
            : 'hover:shadow-lg'
      }`}
    >
      {!hideEditorTools ? (
        <div className="pointer-events-none absolute right-1.5 top-1.5 z-10 sm:right-2 sm:top-2 lg:right-3 lg:top-3">
          <div
            className={`pointer-events-auto flex items-center justify-end gap-0.5 sm:gap-1 px-0.5 py-0.5 transition-opacity duration-200 flex-wrap ${
              showToolsOnHover ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
            }`}
          >
            {PREVIEW_TOOLS.map((tool) => {
              const isHistoryDisabled = (tool.id === 'undo' && !canUndo) || (tool.id === 'redo' && !canRedo);

              return (
                <div key={tool.id} className="relative" data-editor-toolbar-root="true">
                  <button
                    type="button"
                    title={tool.label}
                    disabled={isHistoryDisabled}
                    onMouseDown={(event) => {
                      event.stopPropagation();
                    }}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      void onToolAction?.(tool.id, src, contextKey, preferredAssetId);
                    }}
                    className={`inline-flex h-6 w-6 sm:h-7 sm:w-7 lg:h-9 lg:w-9 appearance-none items-center justify-center border-0 bg-white/60 rounded-lg p-0 text-slate-700 shadow-md transition-all ${
                      isToolHighlighted?.(tool.id, src, contextKey)
                        ? 'scale-110 opacity-100'
                        : 'opacity-90 hover:opacity-100'
                    } ${isHistoryDisabled ? 'cursor-not-allowed opacity-60' : ''}`}
                    aria-label={tool.label}
                  >
                    {tool.id === 'undo' ? (
                      <Undo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
                    ) : tool.id === 'delete' ? (
                      <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5 text-red-600" />
                    ) : tool.id === 'redo' ? (
                      <Redo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5" />
                    ) : (
                      <img
                        src={tool.iconSrc}
                        alt={tool.label}
                        className="h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5 object-contain"
                        draggable={false}
                      />
                    )}
                  </button>
                  {isDropdownToolId(tool.id)
                    ? renderToolDropdown?.(tool.id, src, contextKey, preferredAssetId)
                    : null}
                </div>
              );
            })}

            {DOWNLOAD_FORMAT_PRESETS.map((format) => {
              const selected = selectedFormat === format.id;
              return (
                <button
                  key={`format-${format.id}`}
                  type="button"
                  title={`Convert to ${format.label}`}
                  onMouseDown={(event) => {
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void onFormatSelect?.(src, format.id, preferredAssetId);
                  }}
                  className={`inline-flex h-6 min-w-[34px] items-center justify-center rounded-md px-1.5 text-[10px] font-semibold shadow-md transition-all sm:h-7 sm:min-w-[40px] sm:text-[11px] lg:h-9 lg:min-w-[46px] lg:text-xs ${
                    selected
                      ? 'bg-nova-cyan text-white'
                      : 'bg-white/70 text-slate-700 hover:bg-white/90'
                  }`}
                  aria-label={`Convert to ${format.label}`}
                >
                  {format.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div
        ref={inlineCrop ? inlineCropImageContainerRef : undefined}
        className="relative"
        onPointerMove={inlineCrop ? onInlineCropPointerMove : undefined}
        onPointerUp={inlineCrop ? onInlineCropPointerUp : undefined}
        onPointerCancel={inlineCrop ? onInlineCropPointerUp : undefined}
      >
        <img
          ref={inlineCrop ? inlineCropImageRef : undefined}
          src={src}
          alt={alt}
          className="block h-auto w-full max-w-full transition-transform duration-300 group-hover:scale-[1.01]"
          style={inlineCrop ? {
            transform: `rotate(${inlineCrop.rotateDeg}deg)`,
            transformOrigin: 'center center',
          } : undefined}
          draggable={false}
          onLoad={() => {
            if (inlineCrop) {
              setInlineCropLayoutTick((value) => value + 1);
            }
          }}
        />

        {isProcessing ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-lg">
              <Loader2 className="h-4 w-4 animate-spin text-nova-cyan" />
              Processing...
            </div>
          </div>
        ) : feedback ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/28 backdrop-blur-[1px]">
            <div
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold shadow-lg ${
                feedback.kind === 'success' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
              }`}
            >
              {feedback.kind === 'success' ? (
                <Check className="h-4 w-4" />
              ) : (
                <span className="inline-block h-2 w-2 rounded-full bg-current" aria-hidden="true" />
              )}
              {feedback.message}
            </div>
          </div>
        ) : null}

        {inlineCrop && inlineCropOverlayStyle ? (
          <div
            className="absolute inset-0 z-20 flex items-stretch justify-stretch"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <div
              className="absolute border-2 border-nova-cyan/90 bg-nova-cyan/5 cursor-move"
              style={{
                left: `${inlineCropOverlayStyle.left}px`,
                top: `${inlineCropOverlayStyle.top}px`,
                width: `${inlineCropOverlayStyle.width}px`,
                height: `${inlineCropOverlayStyle.height}px`,
              }}
              onPointerDown={(event) => onInlineCropPointerDown(event, 'move')}
            >
              {(
                [
                  { handle: 'nw', className: '-left-2 -top-2 cursor-nwse-resize' },
                  { handle: 'ne', className: '-right-2 -top-2 cursor-nesw-resize' },
                  { handle: 'sw', className: '-left-2 -bottom-2 cursor-nesw-resize' },
                  { handle: 'se', className: '-right-2 -bottom-2 cursor-nwse-resize' },
                  { handle: 'n', className: 'left-1/2 -top-2 -translate-x-1/2 cursor-ns-resize' },
                  { handle: 's', className: 'left-1/2 -bottom-2 -translate-x-1/2 cursor-ns-resize' },
                  { handle: 'e', className: 'top-1/2 -right-2 -translate-y-1/2 cursor-ew-resize' },
                  { handle: 'w', className: 'top-1/2 -left-2 -translate-y-1/2 cursor-ew-resize' },
                ] as const
              ).map((entry) => (
                <div
                  key={entry.handle}
                  className={`absolute h-4 w-4 rounded-full border border-white bg-nova-cyan ${entry.className}`}
                  onPointerDown={(event) =>
                    onInlineCropPointerDown(
                      event,
                      entry.handle as
                        | 'n'
                        | 's'
                        | 'e'
                        | 'w'
                        | 'ne'
                        | 'nw'
                        | 'se'
                        | 'sw',
                    )
                  }
                />
              ))}
            </div>

            <div className="pointer-events-auto absolute bottom-2 right-2 flex items-center gap-1 rounded bg-black/65 px-2 py-1" data-editor-toolbar-root="true">
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onInlineCropRotate?.(-90);
                }}
                className="rounded bg-slate-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-600"
              >
                Rot -90°
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onInlineCropRotate?.(90);
                }}
                className="rounded bg-slate-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-600"
              >
                Rot +90°
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onInlineCropCancel?.();
                }}
                className="rounded bg-slate-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onInlineCropSave?.();
                }}
                className="rounded bg-nova-cyan px-2 py-1 text-[11px] font-medium text-white hover:bg-nova-blue"
              >
                Save
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

