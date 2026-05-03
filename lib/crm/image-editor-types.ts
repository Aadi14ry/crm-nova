export type ImageEditorDimensionPresetId =
  | 'original'
  | 'signature'
  | 'photo'
  | 'a4';

export type ImageEditorSizePresetId =
  | 'original'
  | '50kb'
  | '150kb'
  | '200kb'
  | '300kb';

export type ImageEditorFormatId = 'jpg' | 'png' | 'pdf';

export type ImageEditorActionType =
  | 'original'
  | 'remove-background'
  | 'scanner-enhance'
  | 'crop'
  | 'rotate'
  | 'dimensions'
  | 'size'
  | 'format-conversion';

export interface ImageEditorBootstrapImageInput {
  sourceMessageId: string;
  sourcePhoneE164: string;
  sourceUrl: string;
}

export interface ImageEditorVersionSummary {
  index: number;
  mimeType: string;
  widthPx: number | null;
  heightPx: number | null;
  byteSize: number | null;
  viewUrl: string;
  downloadUrl: string;
  actionType: ImageEditorActionType;
  createdAt: string;
}

export interface ImageEditorAssetSummary {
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
  selectedDimensionPreset: ImageEditorDimensionPresetId;
  selectedSizePreset: ImageEditorSizePresetId;
  selectedFormat: ImageEditorFormatId;
  currentVersion: ImageEditorVersionSummary;
}

export interface ImageEditorBootstrapResult {
  assets: ImageEditorAssetSummary[];
}

export interface ImageEditorPersistDerivedVersionInput {
  assetId: string;
  idempotencyKey: string;
  actionType: Exclude<ImageEditorActionType, 'original' | 'remove-background' | 'scanner-enhance'>;
  expectedRevision: number;
  mimeType: string;
  widthPx?: number | null;
  heightPx?: number | null;
  byteSize?: number | null;
  binary: Buffer;
  actionPayload?: Record<string, unknown>;
  selectedDimensionPreset?: ImageEditorDimensionPresetId;
  selectedSizePreset?: ImageEditorSizePresetId;
  selectedFormat?: ImageEditorFormatId;
  actorUserId: string;
}

export interface ImageEditorUndoRedoInput {
  assetId: string;
  expectedRevision: number;
  direction: 'undo' | 'redo';
}

export interface ImageEditorProviderActionInput {
  assetId: string;
  idempotencyKey: string;
  expectedRevision: number;
  actionType: Extract<ImageEditorActionType, 'remove-background' | 'scanner-enhance'>;
  selectedDimensionPreset?: ImageEditorDimensionPresetId;
  selectedSizePreset?: ImageEditorSizePresetId;
  selectedFormat?: ImageEditorFormatId;
  actorUserId: string;
}

export interface ImageEditorPreferencesInput {
  selectedDimensionPreset?: ImageEditorDimensionPresetId;
  selectedSizePreset?: ImageEditorSizePresetId;
  selectedFormat?: ImageEditorFormatId;
}

export interface ImageEditorCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageEditorExecuteActionInput {
  assetId: string;
  idempotencyKey: string;
  expectedRevision: number;
  actionType:
    | 'remove-background'
    | 'scanner-enhance'
    | 'crop'
    | 'rotate'
    | 'dimensions'
    | 'size'
    | 'format-conversion';
  payload?: Record<string, unknown>;
  preferences?: ImageEditorPreferencesInput;
  actorUserId: string;
}

export interface ImageEditorActionResult {
  asset: ImageEditorAssetSummary;
}

