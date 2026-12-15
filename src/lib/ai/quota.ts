import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { parseServerEnv } from '@/lib/env';
import { getUserLocalDate } from '@/lib/nutrition';
import type { Database } from '@/types/database';
import type { AiFeatureName, AiUsageStatus } from './schemas';

export interface QuotaCheckResult {
  allowed: boolean;
  used: number;
  limit: number;
}

/**
 * Computes the UTC ISO timestamp corresponding to 00:00:00 of the user's current local date
 * in `timezone` (falls back to UTC if invalid).
 */
export function getLocalDayStartUtcIso(
  timezone?: string | null,
  now = new Date(),
): string {
  const localDate = getUserLocalDate(timezone, now);
  const midnightGuessUtc = new Date(`${localDate}T00:00:00.000Z`);

  let tz = 'UTC';
  if (timezone?.trim()) {
    try {
      Intl.DateTimeFormat('en-US', { timeZone: timezone.trim() }).format(now);
      tz = timezone.trim();
    } catch {
      tz = 'UTC';
    }
  }

  if (tz === 'UTC') {
    return midnightGuessUtc.toISOString();
  }

  // Format midnightGuessUtc in the target timezone to find its offset from UTC.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(midnightGuessUtc);

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');

  const tzYear = getPart('year');
  const tzMonth = getPart('month');
  const tzDay = getPart('day');
  const tzHour = getPart('hour') === 24 ? 0 : getPart('hour');
  const tzMinute = getPart('minute');
  const tzSecond = getPart('second');

  const tzAsUtcMs = Date.UTC(tzYear, tzMonth - 1, tzDay, tzHour, tzMinute, tzSecond);
  const offsetMs = tzAsUtcMs - midnightGuessUtc.getTime();
  return new Date(midnightGuessUtc.getTime() - offsetMs).toISOString();
}

/**
 * Checks whether the user still has daily AI quota remaining (`ai_usage` rows
 * with status `'ok'` or `'error'`, excluding `'cache_hit'` and `'quota'`).
 */
export async function checkUserAiQuota(params: {
  adminClient: SupabaseClient<Database>;
  userId: string;
  timezone?: string | null;
  dailyLimit?: number;
}): Promise<QuotaCheckResult> {
  const limit = params.dailyLimit ?? parseServerEnv().AI_DAILY_LIMIT_PER_USER;
  const sinceIso = getLocalDayStartUtcIso(params.timezone);

  const { count, error } = await params.adminClient
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', params.userId)
    .in('status', ['ok', 'error'])
    .gte('created_at', sinceIso);

  if (error) {
    // Fail open only on transient DB read errors? No, treat safely with used=0 so DB search still works.
    return { allowed: true, used: 0, limit };
  }

  const used = count ?? 0;
  return {
    allowed: used < limit,
    used,
    limit,
  };
}

export async function recordAiUsage(params: {
  adminClient: SupabaseClient<Database>;
  userId: string;
  feature: AiFeatureName;
  status: AiUsageStatus;
  latencyMs?: number | null;
}): Promise<void> {
  await params.adminClient.from('ai_usage').insert({
    user_id: params.userId,
    feature: params.feature,
    status: params.status,
    latency_ms: params.latencyMs ?? null,
  });
}
