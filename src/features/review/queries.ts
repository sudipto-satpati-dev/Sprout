'use client';

import type { WeeklyReviewResult } from '@/lib/ai/insights-ai';
import { shiftIsoDate, type ChallengeMetric } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';

export const reviewQueryKeys = {
  week: (userId: string, weekStart: string) =>
    ['weekly-review', userId, weekStart] as const,
};

export async function fetchWeeklyReviewClient(params: {
  weekStart: string;
  refresh?: boolean;
}): Promise<WeeklyReviewResult> {
  const res = await fetch('/api/ai/insights', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      week_start: params.weekStart,
      refresh: Boolean(params.refresh),
    }),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(body?.error?.message ?? 'Could not load weekly review.');
  }

  return (await res.json()) as WeeklyReviewResult;
}

export interface SimpleGroupOption {
  id: string;
  name: string;
}

export async function createChallengeFromFocusClient(params: {
  userId: string;
  weekStart: string;
  title: string;
  metric: ChallengeMetric;
  target: number;
  groupId?: string | null;
}): Promise<{ kind: 'group_challenge' | 'personal_habit'; id: string }> {
  const supabase = createClient();

  if (params.groupId) {
    const nextMonday = shiftIsoDate(params.weekStart, 7);
    const nextSunday = shiftIsoDate(nextMonday, 6);

    const { data, error } = await supabase
      .from('challenges')
      .insert({
        group_id: params.groupId,
        title: params.title.slice(0, 120),
        metric: params.metric,
        target: Math.max(1, params.target),
        starts_on: nextMonday,
        ends_on: nextSunday,
        created_by: params.userId,
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Could not create group challenge.');
    }

    await supabase
      .from('weekly_reviews')
      .update({
        challenge_created_id: data.id,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', params.userId)
      .eq('week_start', params.weekStart);

    return { kind: 'group_challenge', id: data.id };
  }

  // Fallback when user has no groups: create an active personal weekly habit focus
  const { data: habitData, error: habitError } = await supabase
    .from('habits')
    .insert({
      user_id: params.userId,
      name: params.title.slice(0, 80),
      icon: 'target',
      color: 'green',
      kind: 'boolean',
      schedule: { type: 'weekly_count', count: Math.min(7, Math.max(1, params.target)) },
      is_active: true,
    })
    .select('id')
    .single();

  if (habitError || !habitData) {
    throw new Error(habitError?.message ?? 'Could not save focus habit.');
  }

  await supabase
    .from('weekly_reviews')
    .update({
      challenge_created_id: habitData.id,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', params.userId)
    .eq('week_start', params.weekStart);

  return { kind: 'personal_habit', id: habitData.id };
}
