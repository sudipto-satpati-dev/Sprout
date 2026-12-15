import 'server-only';

import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ZodType } from 'zod';
import type { Database, Json } from '@/types/database';
import { AI_CACHE_TTL_MS } from './constants';
import type { AiFeatureName } from './schemas';

/**
 * Deterministic SHA-256 cache key per `05_AI_AND_FOOD_ENGINE.md` §2:
 * sha256(feature + promptVersion + normalizedInput)
 */
export function buildAiCacheKey(params: {
  feature: AiFeatureName;
  promptVersion: string;
  normalizedInput: string;
}): string {
  return createHash('sha256')
    .update(`${params.feature}:${params.promptVersion}:${params.normalizedInput}`)
    .digest('hex');
}

export function isCacheEntryFresh(
  createdAtIso: string | null | undefined,
  nowMs = Date.now(),
  ttlMs = AI_CACHE_TTL_MS,
): boolean {
  if (!createdAtIso) return false;
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs <= ttlMs;
}

export async function readAiCache<T>(params: {
  adminClient: SupabaseClient<Database>;
  key: string;
  schema: ZodType<T>;
  nowMs?: number;
}): Promise<T | null> {
  const { data, error } = await params.adminClient
    .from('ai_cache')
    .select('response, created_at')
    .eq('key', params.key)
    .maybeSingle();

  if (error || !data) return null;
  if (!isCacheEntryFresh(data.created_at, params.nowMs)) return null;

  const parsed = params.schema.safeParse(data.response);
  return parsed.success ? parsed.data : null;
}

export async function writeAiCache(params: {
  adminClient: SupabaseClient<Database>;
  key: string;
  feature: AiFeatureName;
  response: NonNullable<Json>;
}): Promise<void> {
  await params.adminClient.from('ai_cache').upsert(
    {
      key: params.key,
      feature: params.feature,
      response: params.response,
      created_at: new Date().toISOString(),
    },
    { onConflict: 'key' },
  );
}
