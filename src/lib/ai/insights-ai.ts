import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { buildAiCacheKey, readAiCache, writeAiCache } from '@/lib/ai/cache';
import { AiUnavailableError, generateStructuredJson } from '@/lib/ai/client';
import {
  AI_TEMPERATURE_STRUCTURED,
  WEEKLY_INSIGHTS_PROMPT_VERSION,
} from '@/lib/ai/constants';
import {
  buildWeeklyInsightsUserPrompt,
  WEEKLY_INSIGHTS_SYSTEM_PROMPT,
  weeklyInsightsGeminiSchema,
} from '@/lib/ai/prompts/weekly_insights_v1';
import { checkUserAiQuota, recordAiUsage } from '@/lib/ai/quota';
import {
  aiWeeklyInsightsResponseSchema,
  type AiWeeklyInsightsResponse,
} from '@/lib/ai/schemas';
import {
  buildFallbackWeeklyInsights,
  weeklyReviewStatsSchema,
  type WeeklyReviewInsights,
  type WeeklyReviewStats,
} from '@/lib/nutrition';
import type { Database, Json } from '@/types/database';

export interface WeeklyReviewResult {
  weekStart: string;
  stats: WeeklyReviewStats;
  insights: WeeklyReviewInsights;
  aiStatus: 'ok' | 'cache_hit' | 'quota' | 'unavailable' | 'empty_week' | 'pending_ai';
  challengeCreatedId: string | null;
}

/**
 * Fast SSR loader: computes SQL stats and returns saved AI insights (or deterministic fallback)
 * without calling Gemini or requiring the service role client.
 */
export async function loadWeeklyReviewSnapshotServer(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  weekStart: string;
}): Promise<WeeklyReviewResult> {
  const { data: rawStats, error: rpcError } = await params.supabase.rpc(
    'get_weekly_review_stats',
    { p_week_start: params.weekStart },
  );

  if (rpcError) {
    throw new Error(rpcError.message);
  }

  const stats = weeklyReviewStatsSchema.parse(rawStats);

  const { data: existingReview } = await params.supabase
    .from('weekly_reviews')
    .select('ai_insights, challenge_created_id')
    .eq('user_id', params.userId)
    .eq('week_start', params.weekStart)
    .maybeSingle();

  const challengeCreatedId = existingReview?.challenge_created_id ?? null;

  if (existingReview?.ai_insights) {
    const parsedSaved = aiWeeklyInsightsResponseSchema.safeParse(
      existingReview.ai_insights,
    );
    if (parsedSaved.success) {
      return {
        weekStart: params.weekStart,
        stats,
        insights: { ...parsedSaved.data, source: 'ai' },
        aiStatus: 'cache_hit',
        challengeCreatedId,
      };
    }
  }

  const hasAnyActivity =
    stats.logging_days > 0 ||
    stats.workouts_count > 0 ||
    stats.habit_done_count > 0 ||
    stats.water_days > 0 ||
    stats.avg_sleep_hours !== null;

  return {
    weekStart: params.weekStart,
    stats,
    insights: buildFallbackWeeklyInsights(stats),
    aiStatus: hasAnyActivity ? 'pending_ai' : 'empty_week',
    challengeCreatedId,
  };
}

export async function generateOrLoadWeeklyReview(params: {
  supabase: SupabaseClient<Database>;
  adminClient: SupabaseClient<Database>;
  userId: string;
  timezone: string | null;
  weekStart: string;
  refresh?: boolean;
}): Promise<WeeklyReviewResult> {
  const { data: rawStats, error: rpcError } = await params.supabase.rpc(
    'get_weekly_review_stats',
    { p_week_start: params.weekStart },
  );

  if (rpcError) {
    throw new Error(rpcError.message);
  }

  const stats = weeklyReviewStatsSchema.parse(rawStats);

  const { data: existingReview } = await params.supabase
    .from('weekly_reviews')
    .select('ai_insights, challenge_created_id')
    .eq('user_id', params.userId)
    .eq('week_start', params.weekStart)
    .maybeSingle();

  const challengeCreatedId = existingReview?.challenge_created_id ?? null;

  if (!params.refresh && existingReview?.ai_insights) {
    const parsedSaved = aiWeeklyInsightsResponseSchema.safeParse(
      existingReview.ai_insights,
    );
    if (parsedSaved.success) {
      await params.supabase
        .from('weekly_reviews')
        .update({
          stats: stats as unknown as NonNullable<Json>,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', params.userId)
        .eq('week_start', params.weekStart);

      return {
        weekStart: params.weekStart,
        stats,
        insights: { ...parsedSaved.data, source: 'ai' },
        aiStatus: 'cache_hit',
        challengeCreatedId,
      };
    }
  }

  const hasAnyActivity =
    stats.logging_days > 0 ||
    stats.workouts_count > 0 ||
    stats.habit_done_count > 0 ||
    stats.water_days > 0 ||
    stats.avg_sleep_hours !== null;

  if (!hasAnyActivity) {
    const fallback = buildFallbackWeeklyInsights(stats);
    await params.supabase.from('weekly_reviews').upsert(
      {
        user_id: params.userId,
        week_start: params.weekStart,
        stats: stats as unknown as NonNullable<Json>,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,week_start' },
    );

    return {
      weekStart: params.weekStart,
      stats,
      insights: fallback,
      aiStatus: 'empty_week',
      challengeCreatedId,
    };
  }

  const userPrompt = buildWeeklyInsightsUserPrompt(stats);
  const cacheKey = buildAiCacheKey({
    feature: 'insights',
    promptVersion: WEEKLY_INSIGHTS_PROMPT_VERSION,
    normalizedInput: userPrompt,
  });

  if (!params.refresh) {
    const cached = await readAiCache<AiWeeklyInsightsResponse>({
      adminClient: params.adminClient,
      key: cacheKey,
      schema: aiWeeklyInsightsResponseSchema,
    });

    if (cached) {
      await recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'insights',
        status: 'cache_hit',
        latencyMs: 0,
      });

      await params.supabase.from('weekly_reviews').upsert(
        {
          user_id: params.userId,
          week_start: params.weekStart,
          stats: stats as unknown as NonNullable<Json>,
          ai_insights: cached as unknown as NonNullable<Json>,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,week_start' },
      );

      return {
        weekStart: params.weekStart,
        stats,
        insights: { ...cached, source: 'ai' },
        aiStatus: 'cache_hit',
        challengeCreatedId,
      };
    }
  }

  const quota = await checkUserAiQuota({
    adminClient: params.adminClient,
    userId: params.userId,
    timezone: params.timezone,
  });

  if (!quota.allowed) {
    await recordAiUsage({
      adminClient: params.adminClient,
      userId: params.userId,
      feature: 'insights',
      status: 'quota',
      latencyMs: 0,
    });
    const fallback = buildFallbackWeeklyInsights(stats);
    await params.supabase.from('weekly_reviews').upsert(
      {
        user_id: params.userId,
        week_start: params.weekStart,
        stats: stats as unknown as NonNullable<Json>,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,week_start' },
    );

    return {
      weekStart: params.weekStart,
      stats,
      insights: fallback,
      aiStatus: 'quota',
      challengeCreatedId,
    };
  }

  try {
    const aiResult = await generateStructuredJson({
      feature: 'insights',
      systemPrompt: WEEKLY_INSIGHTS_SYSTEM_PROMPT,
      userPrompt,
      responseSchema: weeklyInsightsGeminiSchema,
      zodSchema: aiWeeklyInsightsResponseSchema,
      temperature: AI_TEMPERATURE_STRUCTURED,
      itemCount: 3,
    });

    await Promise.all([
      recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'insights',
        status: 'ok',
        latencyMs: aiResult.latencyMs,
      }),
      writeAiCache({
        adminClient: params.adminClient,
        key: cacheKey,
        feature: 'insights',
        response: aiResult.data as unknown as NonNullable<Json>,
      }),
      params.supabase.from('weekly_reviews').upsert(
        {
          user_id: params.userId,
          week_start: params.weekStart,
          stats: stats as unknown as NonNullable<Json>,
          ai_insights: aiResult.data as unknown as NonNullable<Json>,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,week_start' },
      ),
    ]);

    return {
      weekStart: params.weekStart,
      stats,
      insights: { ...aiResult.data, source: 'ai' },
      aiStatus: 'ok',
      challengeCreatedId,
    };
  } catch (err) {
    const isUnavailable = err instanceof AiUnavailableError;
    if (isUnavailable) {
      await recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'insights',
        status: 'error',
        latencyMs: 0,
      });
    }

    const fallback = buildFallbackWeeklyInsights(stats);
    await params.supabase.from('weekly_reviews').upsert(
      {
        user_id: params.userId,
        week_start: params.weekStart,
        stats: stats as unknown as NonNullable<Json>,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,week_start' },
    );

    return {
      weekStart: params.weekStart,
      stats,
      insights: fallback,
      aiStatus: 'unavailable',
      challengeCreatedId,
    };
  }
}
