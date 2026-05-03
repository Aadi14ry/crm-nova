function readEnv(name: string) {
  return process.env[name]?.trim() ?? '';
}

export interface ImageEditorProviderConfig {
  removeBackgroundApiKey: string;
  removeBackgroundApiBaseUrl: string;
  providerTimeoutMs: number;
  providerMaxRetries: number;
}

export function getImageEditorMissingConfig() {
  const required = ['IMAGE_EDITOR_REMOVE_BG_API_KEY'] as const;

  return required.filter((key) => !readEnv(key));
}

function parseIntEnv(name: string, fallback: number) {
  const raw = readEnv(name);
  if (!raw) {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.floor(parsed);
}

export function getImageEditorProviderConfig(): ImageEditorProviderConfig {
  const missing = getImageEditorMissingConfig();
  if (missing.length > 0) {
    throw new Error(`Missing image editor provider env: ${missing.join(', ')}`);
  }

  return {
    removeBackgroundApiKey: readEnv('IMAGE_EDITOR_REMOVE_BG_API_KEY'),
    removeBackgroundApiBaseUrl:
      readEnv('IMAGE_EDITOR_REMOVE_BG_API_BASE_URL') || 'https://api.remove.bg/v1.0',
    providerTimeoutMs: parseIntEnv('IMAGE_EDITOR_PROVIDER_TIMEOUT_MS', 30000),
    providerMaxRetries: parseIntEnv('IMAGE_EDITOR_PROVIDER_MAX_RETRIES', 2),
  };
}

