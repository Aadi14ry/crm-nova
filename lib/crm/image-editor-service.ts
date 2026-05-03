import {
  applyCropTransform,
  applyPresetTransform,
  applyRotateTransform,
} from './image-editor-transform';
import {
  completeProviderAction,
  deleteImageEditorAsset,
  failProviderAction,
  getEditorActionByIdempotency,
  getImageEditorAssetById,
  getImageEditorAssetLatestBinary,
  persistDerivedEditorVersion,
  registerPendingProviderAction,
  undoRedoEditorAsset,
  updateEditorAssetPreferences,
} from './image-editor-repository';
import type {
  ImageEditorCropRect,
  ImageEditorExecuteActionInput,
  ImageEditorFormatId,
  ImageEditorPreferencesInput,
} from './image-editor-types';
import {
  enhanceScannerWithProvider,
  removeBackgroundWithProvider,
} from './image-editor-providers';

function normalizeFormat(input: unknown, fallback: ImageEditorFormatId): ImageEditorFormatId {
  if (input === 'jpg' || input === 'png' || input === 'pdf') {
    return input;
  }

  return fallback;
}

function normalizePreferences(
  current: {
    selectedDimensionPreset: 'original' | 'signature' | 'photo' | 'a4';
    selectedSizePreset: 'original' | '50kb' | '150kb' | '200kb' | '300kb';
    selectedFormat: ImageEditorFormatId;
  },
  next?: ImageEditorPreferencesInput,
) {
  const dimensionPreset =
    next?.selectedDimensionPreset === 'original' ||
    next?.selectedDimensionPreset === 'signature' ||
    next?.selectedDimensionPreset === 'photo' ||
    next?.selectedDimensionPreset === 'a4'
      ? next.selectedDimensionPreset
      : current.selectedDimensionPreset;

  const sizePreset =
    next?.selectedSizePreset === 'original' ||
    next?.selectedSizePreset === '50kb' ||
    next?.selectedSizePreset === '150kb' ||
    next?.selectedSizePreset === '200kb' ||
    next?.selectedSizePreset === '300kb'
      ? next.selectedSizePreset
      : current.selectedSizePreset;

  const format = normalizeFormat(next?.selectedFormat, current.selectedFormat);

  return {
    dimensionPreset,
    sizePreset,
    format,
  };
}

function parseRotateValue(input: unknown) {
  const parsed = Number(input);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return parsed;
}

function parseCropRect(input: unknown): ImageEditorCropRect {
  const record = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};

  const x = Number(record.x);
  const y = Number(record.y);
  const width = Number(record.width);
  const height = Number(record.height);

  if (![x, y, width, height].every((value) => Number.isFinite(value))) {
    throw new Error('Invalid crop rectangle payload.');
  }

  return {
    x,
    y,
    width,
    height,
  };
}

function imageFormatFromMimeType(mimeType: string): Exclude<ImageEditorFormatId, 'pdf'> {
  if (mimeType === 'image/jpeg') {
    return 'jpg';
  }

  return 'png';
}

function resolvePersistableFormat(
  selectedFormat: ImageEditorFormatId,
  currentVersionMimeType: string,
): Exclude<ImageEditorFormatId, 'pdf'> {
  if (selectedFormat === 'jpg' || selectedFormat === 'png') {
    return selectedFormat;
  }

  return imageFormatFromMimeType(currentVersionMimeType);
}

export async function executeImageEditorAction(input: ImageEditorExecuteActionInput) {
  const currentAsset = await getImageEditorAssetById(input.assetId);
  if (!currentAsset) {
    throw new Error('Image editor asset not found.');
  }

  const preferences = normalizePreferences(
    {
      selectedDimensionPreset: currentAsset.selectedDimensionPreset,
      selectedSizePreset: currentAsset.selectedSizePreset,
      selectedFormat: currentAsset.selectedFormat,
    },
    input.preferences,
  );
  const persistableFormat = resolvePersistableFormat(
    preferences.format,
    currentAsset.currentVersion.mimeType,
  );

  if (input.actionType === 'remove-background' || input.actionType === 'scanner-enhance') {
    const pendingAction = await registerPendingProviderAction({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
      expectedRevision: input.expectedRevision,
      actionType: input.actionType,
      selectedDimensionPreset: preferences.dimensionPreset,
      selectedSizePreset: preferences.sizePreset,
      selectedFormat: preferences.format,
      actorUserId: input.actorUserId,
    });

    if (pendingAction.alreadyExists && pendingAction.status === 'succeeded') {
      const latest = await getImageEditorAssetById(input.assetId);
      if (!latest) {
        throw new Error('Unable to read image editor asset after idempotent provider action replay.');
      }

      return {
        asset: latest,
      };
    }

    if (pendingAction.alreadyExists && pendingAction.status === 'pending') {
      throw new Error('A matching action is already processing. Please wait and retry.');
    }

    const latestBinary = await getImageEditorAssetLatestBinary(input.assetId);
    if (!latestBinary) {
      throw new Error('Unable to load source image binary for provider action.');
    }

    try {
      const providerResult =
        input.actionType === 'remove-background'
          ? await removeBackgroundWithProvider({
              sourceBinary: latestBinary.buffer,
              sourceMimeType: latestBinary.mimeType,
            })
          : await enhanceScannerWithProvider({
              sourceBinary: latestBinary.buffer,
              sourceMimeType: latestBinary.mimeType,
              outputFormat: persistableFormat,
              sizePreset: preferences.sizePreset,
            });

      return completeProviderAction({
        actionId: pendingAction.actionId,
        assetId: input.assetId,
        expectedRevision: input.expectedRevision,
        actionType: input.actionType,
        binary: providerResult.binary,
        mimeType: providerResult.mimeType,
        actorUserId: input.actorUserId,
        selectedDimensionPreset: preferences.dimensionPreset,
        selectedSizePreset: preferences.sizePreset,
        selectedFormat: preferences.format,
        providerName: providerResult.providerName,
        providerLatencyMs: providerResult.latencyMs,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Provider action failed.';
      await failProviderAction({
        actionId: pendingAction.actionId,
        error: message,
        providerName: input.actionType === 'remove-background' ? 'remove.bg' : 'scanner-enhance',
        providerLatencyMs: 0,
      });
      throw error;
    }
  }

  if (input.actionType === 'crop') {
    const existingAction = await getEditorActionByIdempotency({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
    });

    if (existingAction?.status === 'pending') {
      throw new Error('A matching action is already processing. Please wait and retry.');
    }

    if (existingAction?.status === 'succeeded') {
      const latest = await getImageEditorAssetById(input.assetId);
      if (!latest) {
        throw new Error('Unable to read image editor asset after idempotent action replay.');
      }

      return {
        asset: latest,
      };
    }

    const latestBinary = await getImageEditorAssetLatestBinary(input.assetId);
    if (!latestBinary) {
      throw new Error('Unable to load source image binary for crop action.');
    }

    const cropRect = parseCropRect(input.payload?.cropRect);
    const rotateDeg = parseRotateValue(input.payload?.rotateDeg);

    const transformed = await applyCropTransform({
      sourceBinary: latestBinary.buffer,
      cropRect,
      rotateDeg,
      outputFormat: persistableFormat,
      sizePreset: preferences.sizePreset,
    });

    return persistDerivedEditorVersion({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
      actionType: 'crop',
      expectedRevision: input.expectedRevision,
      mimeType: transformed.mimeType,
      widthPx: transformed.widthPx,
      heightPx: transformed.heightPx,
      byteSize: transformed.buffer.length,
      binary: transformed.buffer,
      actionPayload: {
        cropRect,
        rotateDeg,
      },
      selectedDimensionPreset: preferences.dimensionPreset,
      selectedSizePreset: preferences.sizePreset,
      selectedFormat: preferences.format,
      actorUserId: input.actorUserId,
    });
  }

  if (input.actionType === 'rotate') {
    const existingAction = await getEditorActionByIdempotency({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
    });

    if (existingAction?.status === 'pending') {
      throw new Error('A matching action is already processing. Please wait and retry.');
    }

    if (existingAction?.status === 'succeeded') {
      const latest = await getImageEditorAssetById(input.assetId);
      if (!latest) {
        throw new Error('Unable to read image editor asset after idempotent action replay.');
      }

      return {
        asset: latest,
      };
    }

    const latestBinary = await getImageEditorAssetLatestBinary(input.assetId);
    if (!latestBinary) {
      throw new Error('Unable to load source image binary for rotate action.');
    }

    const rotateDeg = parseRotateValue(input.payload?.rotateDeg);
    const transformed = await applyRotateTransform({
      sourceBinary: latestBinary.buffer,
      rotateDeg,
      outputFormat: persistableFormat,
      sizePreset: preferences.sizePreset,
    });

    return persistDerivedEditorVersion({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
      actionType: 'rotate',
      expectedRevision: input.expectedRevision,
      mimeType: transformed.mimeType,
      widthPx: transformed.widthPx,
      heightPx: transformed.heightPx,
      byteSize: transformed.buffer.length,
      binary: transformed.buffer,
      actionPayload: {
        rotateDeg,
      },
      selectedDimensionPreset: preferences.dimensionPreset,
      selectedSizePreset: preferences.sizePreset,
      selectedFormat: preferences.format,
      actorUserId: input.actorUserId,
    });
  }

  if (
    input.actionType === 'dimensions' ||
    input.actionType === 'size' ||
    input.actionType === 'format-conversion'
  ) {
    const existingAction = await getEditorActionByIdempotency({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
    });

    if (existingAction?.status === 'pending') {
      throw new Error('A matching action is already processing. Please wait and retry.');
    }

    if (existingAction?.status === 'succeeded') {
      const latest = await getImageEditorAssetById(input.assetId);
      if (!latest) {
        throw new Error('Unable to read image editor asset after idempotent action replay.');
      }

      return {
        asset: latest,
      };
    }

    const latestBinary = await getImageEditorAssetLatestBinary(input.assetId);
    if (!latestBinary) {
      throw new Error('Unable to load source image binary for conversion action.');
    }

    const transformed = await applyPresetTransform({
      sourceBinary: latestBinary.buffer,
      outputFormat: persistableFormat,
      dimensionPreset: preferences.dimensionPreset,
      sizePreset: preferences.sizePreset,
    });

    return persistDerivedEditorVersion({
      assetId: input.assetId,
      idempotencyKey: input.idempotencyKey,
      actionType: input.actionType,
      expectedRevision: input.expectedRevision,
      mimeType: transformed.mimeType,
      widthPx: transformed.widthPx,
      heightPx: transformed.heightPx,
      byteSize: transformed.buffer.length,
      binary: transformed.buffer,
      actionPayload: {
        selectedDimensionPreset: preferences.dimensionPreset,
        selectedSizePreset: preferences.sizePreset,
        selectedFormat: preferences.format,
      },
      selectedDimensionPreset: preferences.dimensionPreset,
      selectedSizePreset: preferences.sizePreset,
      selectedFormat: preferences.format,
      actorUserId: input.actorUserId,
    });
  }

  throw new Error(`Unsupported image editor action: ${input.actionType}`);
}

export async function undoImageEditorAsset(options: {
  assetId: string;
  expectedRevision: number;
}) {
  return undoRedoEditorAsset({
    assetId: options.assetId,
    expectedRevision: options.expectedRevision,
    direction: 'undo',
  });
}

export async function redoImageEditorAsset(options: {
  assetId: string;
  expectedRevision: number;
}) {
  return undoRedoEditorAsset({
    assetId: options.assetId,
    expectedRevision: options.expectedRevision,
    direction: 'redo',
  });
}

export async function persistImageEditorPreferences(options: {
  assetId: string;
  expectedRevision: number;
  preferences?: ImageEditorPreferencesInput;
}) {
  return updateEditorAssetPreferences({
    assetId: options.assetId,
    expectedRevision: options.expectedRevision,
    selectedDimensionPreset: options.preferences?.selectedDimensionPreset,
    selectedSizePreset: options.preferences?.selectedSizePreset,
    selectedFormat: options.preferences?.selectedFormat,
  });
}

export async function resolveImageEditorExport(options: {
  assetId: string;
  format?: ImageEditorFormatId;
}) {
  const asset = await getImageEditorAssetById(options.assetId);
  if (!asset) {
    throw new Error('Image editor asset not found.');
  }

  const latestBinary = await getImageEditorAssetLatestBinary(options.assetId);
  if (!latestBinary) {
    throw new Error('Unable to load image editor asset binary for export.');
  }

  const targetFormat = normalizeFormat(options.format, asset.selectedFormat);
  const transformed = await applyPresetTransform({
    sourceBinary: latestBinary.buffer,
    outputFormat: targetFormat,
    dimensionPreset: asset.selectedDimensionPreset,
    sizePreset: asset.selectedSizePreset,
  });

  return {
    asset,
    format: targetFormat,
    buffer: transformed.buffer,
    mimeType: transformed.mimeType,
  };
}

export async function removeImageEditorAsset(options: {
  assetId: string;
  expectedRevision?: number;
}) {
  return deleteImageEditorAsset({
    assetId: options.assetId,
    expectedRevision: options.expectedRevision,
  });
}

