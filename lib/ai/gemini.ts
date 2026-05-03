import { getGeminiConfig } from './env';

interface GeminiHistoryItem {
  role: 'user' | 'assistant' | 'system';
  content: string;
}npm run devicePixelRatio
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function streamGeminiText(input: StreamGenerateTextInput): Promise<GenerateTextResult> {
  const config = getGeminiConfig();
  const startedAt = Date.now();

  const attachments = Array.isArray(input.attachments)
    ? input.attachments
        .filter(
          (item) =>
            Boolean(item?.mimeType?.trim()) && Boolean(item?.dataBase64?.trim()),
        )
        .slice(0, 6)
    : [];

  const userParts: Array<Record<string, unknown>> = [
    { text: input.prompt },
    ...attachments.map((attachment) => ({
      inline_data: {
        mime_type: attachment.mimeType,
        data: attachment.dataBase64,
      },
    })),
  ];

  const history = input.history
    .filter((item) => Boolean(item.content?.trim()))
    .slice(-20)
    .map((item) => ({
      role: toGeminiRole(item.role),
      parts: [{ text: item.content }],
    }));

  const payload: Record<string, unknown> = {
    contents: [
      ...history,
      {
        role: 'user',
        parts: userParts,
      },
    ],
    generationConfig: {
      ...(typeof config.temperature === 'number' ? { temperature: config.temperature } : {}),
      ...(typeof config.topP === 'number' ? { topP: config.topP } : {}),
      ...(typeof config.maxOutputTokens === 'number'
        ? { maxOutputTokens: config.maxOutputTokens }
        : {}),
    },
  };

  if (config.systemPrompt) {
    payload.systemInstruction = {
      parts: [{ text: config.systemPrompt }],
    };
  }

  const url = `${config.apiBaseUrl}/models/${encodeURIComponent(config.model)}:streamGenerateContent?key=${encodeURIComponent(config.apiKey)}&alt=sse`;

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, config.timeoutMs);

  try {
    return await withGeminiRetry(async () => {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const raw = await response.json().catch(() => ({}));
        const maybeError = (raw as any)?.error?.message;
        const message = typeof maybeError === 'string' && maybeError.trim()
          ? maybeError
          : `Gemini stream request failed with status ${response.status}`;
        throw new Error(message);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalText = '';
      let emittedText = '';
      const rawEvents: Array<Record<string, unknown>> = [];

      const processSseSegment = (segment: string) => {
        const lines = segment
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);

        if (lines.length === 0) {
          return;
        }

        const dataLines = lines
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());

        if (dataLines.length === 0) {
          return;
        }

        const json = dataLines.join('\n').trim();
        if (!json || json === '[DONE]') {
          return;
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(json) as Record<string, unknown>;
          rawEvents.push(parsed);
        } catch {
          return;
        }

        const text = safeExtractText(parsed as Record<string, any>);
        if (!text) {
          return;
        }

        const delta = text.startsWith(emittedText)
          ? text.slice(emittedText.length)
          : text;

        if (!delta) {
          return;
        }

        emittedText += delta;
        finalText += delta;
        input.onChunk(delta);
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const segments = buffer.split(/\r?\n\r?\n/);
        buffer = segments.pop() ?? '';

        for (const segment of segments) {
          processSseSegment(segment);
        }
      }

      const tail = buffer.trim();
      if (tail) {
        processSseSegment(tail);
      }

      const normalizedText = finalText.trim();
      if (!normalizedText) {
        throw new Error('Gemini returned an empty response.');
      }

      const latencyMs = Date.now() - startedAt;
      const lastEvent = rawEvents[rawEvents.length - 1] as any;
      const usage = lastEvent?.usageMetadata;

      return {
        text: normalizedText,
        model: config.model,
        provider: 'gemini',
        tokenUsage: usage && typeof usage === 'object' ? usage : {},
        latencyMs,
        raw: {
          events: rawEvents,
        },
      };
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Gemini request timed out. Please retry.');
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export type {
  GeminiInlineAttachment,
  GeminiHistoryItem,
  GenerateTextInput,
  GenerateTextResult,
  StreamGenerateTextInput,
};

