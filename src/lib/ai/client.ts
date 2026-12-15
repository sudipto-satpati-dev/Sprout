import 'server-only';

import { GoogleGenAI, type Schema } from '@google/genai';
import type { ZodType } from 'zod';
import { parseServerEnv } from '@/lib/env';
import { AI_MAX_RETRIES, AI_RETRY_BASE_DELAY_MS, AI_TIMEOUT_MS } from './constants';
import type { AiFeatureName } from './schemas';

export class AiUnavailableError extends Error {
  readonly code: 'AI_UNAVAILABLE' | 'AI_SCHEMA_ERROR';

  constructor(
    message: string,
    code: 'AI_UNAVAILABLE' | 'AI_SCHEMA_ERROR' = 'AI_UNAVAILABLE',
  ) {
    super(message);
    this.name = 'AiUnavailableError';
    this.code = code;
  }
}

export interface GeminiJsonCallParams<T> {
  feature: AiFeatureName;
  systemPrompt: string;
  userPrompt: string;
  responseSchema: Schema;
  zodSchema: ZodType<T>;
  temperature: number;
  itemCount?: number;
  timeoutMs?: number;
}

export interface GeminiJsonCallResult<T> {
  data: T;
  latencyMs: number;
}

function getHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const record = err as Record<string, unknown>;
  if (typeof record.status === 'number') return record.status;
  if (typeof record.statusCode === 'number') return record.statusCode;
  if (typeof record.message === 'string') {
    const match = record.message.match(/\b(429|500|502|503|504)\b/);
    if (match?.[1]) return Number(match[1]);
  }
  return null;
}

function isRetryableTransportError(err: unknown): boolean {
  const status = getHttpStatus(err);
  if (status === 429 || (status !== null && status >= 500 && status < 600)) {
    return true;
  }
  if (err instanceof Error) {
    if (err.name === 'AbortError') return true;
    if (
      /timeout|timed out|ECONNRESET|ETIMEDOUT|fetch failed|unavailable/i.test(err.message)
    ) {
      return true;
    }
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function logAiEvent(params: {
  feature: AiFeatureName;
  status: 'ok' | 'error' | 'schema_retry';
  latencyMs: number;
  count?: number;
}) {
  // Structured non-PII log: never log raw prompts, user text, or API keys.
  console.info(
    JSON.stringify({
      scope: 'ai',
      feature: params.feature,
      status: params.status,
      latency_ms: params.latencyMs,
      count: params.count ?? 0,
    }),
  );
}

async function callWithTimeoutAndBackoff(params: {
  ai: GoogleGenAI;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  responseSchema: Schema;
  temperature: number;
  timeoutMs: number;
}): Promise<string> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    try {
      const response = await params.ai.models.generateContent({
        model: params.model,
        contents: params.userPrompt,
        config: {
          systemInstruction: params.systemPrompt,
          temperature: params.temperature,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          abortSignal: controller.signal,
        },
      });
      clearTimeout(timer);

      const text = response.text?.trim();
      if (!text) {
        throw new AiUnavailableError(
          'Gemini returned an empty response.',
          'AI_SCHEMA_ERROR',
        );
      }
      return text;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;

      if (attempt < AI_MAX_RETRIES && isRetryableTransportError(err)) {
        const delayMs = AI_RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new AiUnavailableError('Gemini request failed.');
}

/**
 * Executes a schema-constrained Gemini JSON call with timeout, 429/5xx backoff,
 * and a single retry on JSON/Zod schema validation failure.
 */
export async function generateStructuredJson<T>(
  params: GeminiJsonCallParams<T>,
): Promise<GeminiJsonCallResult<T>> {
  const env = parseServerEnv();
  if (!env.GEMINI_API_KEY) {
    throw new AiUnavailableError('Gemini API key is not configured.');
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  const timeoutMs = params.timeoutMs ?? AI_TIMEOUT_MS;
  const startedAt = Date.now();

  // At most 2 schema-validation attempts (initial + 1 retry per 05_AI_AND_FOOD_ENGINE.md §2)
  for (let schemaAttempt = 0; schemaAttempt < 2; schemaAttempt++) {
    try {
      const rawText = await callWithTimeoutAndBackoff({
        ai,
        model: env.GEMINI_MODEL,
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        responseSchema: params.responseSchema,
        temperature: params.temperature,
        timeoutMs,
      });

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw new AiUnavailableError(
          'Gemini returned malformed JSON.',
          'AI_SCHEMA_ERROR',
        );
      }

      const validated = params.zodSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new AiUnavailableError(
          'Gemini response failed schema validation.',
          'AI_SCHEMA_ERROR',
        );
      }

      const latencyMs = Date.now() - startedAt;
      logAiEvent({
        feature: params.feature,
        status: 'ok',
        latencyMs,
        count: params.itemCount,
      });

      return {
        data: validated.data,
        latencyMs,
      };
    } catch (err) {
      if (
        schemaAttempt === 0 &&
        err instanceof AiUnavailableError &&
        err.code === 'AI_SCHEMA_ERROR'
      ) {
        logAiEvent({
          feature: params.feature,
          status: 'schema_retry',
          latencyMs: Date.now() - startedAt,
          count: params.itemCount,
        });
        continue;
      }

      logAiEvent({
        feature: params.feature,
        status: 'error',
        latencyMs: Date.now() - startedAt,
        count: params.itemCount,
      });

      if (err instanceof AiUnavailableError) {
        throw err;
      }
      throw new AiUnavailableError(
        err instanceof Error ? err.message : 'Gemini request failed.',
      );
    }
  }

  throw new AiUnavailableError(
    'Gemini response failed schema validation.',
    'AI_SCHEMA_ERROR',
  );
}
