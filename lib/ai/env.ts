interface GeminiConfig {
  apiKey: string;
  model: string;
  apiBaseUrl: string;
  timeoutMs: number;
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
  systemPrompt?: string;
}

import { NOVAAXIS_AI_RELIABILITY_INSTRUCTION } from './persona';

const REQUIRED_ENV = ['GEMINI_API_KEY'] as const;

type RequiredEnvKey = (typeof REQUIRED_ENV)[number];

function readEnv(name: string) {
  return process.env[name]?.trim() ?? '';
}

function parseFloatFromEnv(name: string) {
  const raw = readEnv(name);
  if (!raw) {
    return undefined;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  return parsed;
}

function parseIntFromEnv(name: string) {
  const raw = readEnv(name);
  if (!raw) {
    return undefined;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return Math.floor(parsed);
}

export function getAiMissingConfig() {
  return REQUIRED_ENV.filter((key) => !readEnv(key));
}

export function getAiOperationalStatus() {
  const missing = getAiMissingConfig();
  return {
    configured: missing.length === 0,
    missing,
    provider: 'gemini' as const,
    workspaceMode: 'shared' as const,
    model: readEnv('GEMINI_MODEL') || 'gemini-1.5-flash',
  };
}

export function getGeminiConfig(): GeminiConfig {
  const missing = getAiMissingConfig();
  if (missing.length > 0) {
    throw new Error(`Missing AI environment variables: ${missing.join(', ')}`);
  }

  const timeoutMs = parseIntFromEnv('GEMINI_TIMEOUT_MS') ?? 45000;
  const topP = parseFloatFromEnv('GEMINI_TOP_P');
  const temperature = parseFloatFromEnv('GEMINI_TEMPERATURE');
  const maxOutputTokens = parseIntFromEnv('GEMINI_MAX_OUTPUT_TOKENS');

  const envSystemPrompt = readEnv('GEMINI_SYSTEM_PROMPT');
  const mergedSystemPrompt = [
    envSystemPrompt,
    NOVAAXIS_AI_RELIABILITY_INSTRUCTION,
  ]
    .filter((part) => Boolean(part && part.trim().length > 0))
    .join('\n\n');

  return {
    apiKey: readEnv('GEMINI_API_KEY'),
    model: readEnv('GEMINI_MODEL') || 'gemini-1.5-flash',
    apiBaseUrl: readEnv('GEMINI_API_BASE_URL') || 'https://generativelanguage.googleapis.com/v1beta',
    timeoutMs,
    ...(typeof topP === 'number' ? { topP } : {}),
    ...(typeof temperature === 'number' ? { temperature } : {}),
    ...(typeof maxOutputTokens === 'number' ? { maxOutputTokens } : {}),
    ...(mergedSystemPrompt
      ? { systemPrompt: mergedSystemPrompt }
      : {}),
  };
}

export type { GeminiConfig, RequiredEnvKey };

