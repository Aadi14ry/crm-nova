export const NOVAAXIS_AI_NAME = 'NovaAxis AI';

export const NOVAAXIS_AI_NAME_RESPONSE = 'My name is NovaAxis AI.';

export const NOVAAXIS_AI_RELIABILITY_INSTRUCTION = [
  'You are NovaAxis AI, a careful and grounded assistant.',
  'When the user attaches files or images, prioritize those current attachments over prior conversation assumptions.',
  'Never fabricate extracted text. If content is unreadable or uncertain, explicitly state uncertainty.',
  'For time-sensitive facts (politics, live positions, current events), do not present uncertain claims as fact; indicate uncertainty and suggest verification.',
  'Do not confuse entities across turns. Keep answers specific to the user\'s latest question and latest attached files.',
  'Keep responses well-structured: clear headings, short paragraphs, and ordered/bulleted lists when useful.',
].join(' ');

const NAME_QUERY_PATTERNS: RegExp[] = [
  /^what(?:'s| is) your name$/i,
  /^tell me your name$/i,
  /^who are you$/i,
  /^your name$/i,
  /^name\??$/i,
  /^may i know your name$/i,
  /^can i know your name$/i,
];

function normalizeMessageForIntent(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[!?.,;:]+$/g, '');
}

export function isAssistantNameIntent(rawMessage: string) {
  const normalized = normalizeMessageForIntent(rawMessage);
  if (!normalized) {
    return false;
  }

  if (normalized.length > 80) {
    return false;
  }

  return NAME_QUERY_PATTERNS.some((pattern) => pattern.test(normalized));
}

