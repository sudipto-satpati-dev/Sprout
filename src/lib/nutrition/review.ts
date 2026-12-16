import { z } from 'zod';
import { shiftIsoDate } from './date';
import type { ChallengeMetric } from './social';

export const dailyCaloriePointSchema = z.object({
  date: z.string(),
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carbs_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
  fiber_g: z.number().nonnegative(),
  logged: z.boolean(),
});

export const weeklyReviewStatsSchema = z.object({
  week_start: z.string(),
  week_end: z.string(),
  calorie_target: z.number().positive(),
  water_target_ml: z.number().positive(),
  avg_kcal: z.number().nonnegative(),
  avg_protein_g: z.number().nonnegative(),
  avg_carbs_g: z.number().nonnegative(),
  avg_fat_g: z.number().nonnegative(),
  avg_fiber_g: z.number().nonnegative(),
  logging_days: z.number().int().nonnegative(),
  days_on_target: z.number().int().nonnegative(),
  total_meals: z.number().int().nonnegative(),
  home_meals: z.number().int().nonnegative(),
  workouts_count: z.number().int().nonnegative(),
  workout_minutes: z.number().int().nonnegative(),
  water_days: z.number().int().nonnegative(),
  avg_sleep_hours: z.number().nullable(),
  avg_mood: z.number().nullable(),
  avg_energy: z.number().nullable(),
  weight_delta_kg: z.number().nullable(),
  habit_done_count: z.number().int().nonnegative(),
  habit_scheduled_count: z.number().int().nonnegative(),
  daily_calories: z.array(dailyCaloriePointSchema),
});

export type DailyCaloriePoint = z.infer<typeof dailyCaloriePointSchema>;
export type WeeklyReviewStats = z.infer<typeof weeklyReviewStatsSchema>;

export interface WeeklyReviewInsights {
  insights: string[];
  focus_title: string;
  focus_metric: ChallengeMetric;
  focus_target: number;
  source: 'ai' | 'fallback';
}

export interface MacroSplitPercentages {
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
}

export function computeMacroSplitPercentages(
  proteinG: number,
  carbsG: number,
  fatG: number,
): MacroSplitPercentages {
  const proteinKcal = Math.max(0, proteinG) * 4;
  const carbsKcal = Math.max(0, carbsG) * 4;
  const fatKcal = Math.max(0, fatG) * 9;
  const total = proteinKcal + carbsKcal + fatKcal;
  if (total <= 0) {
    return { proteinPct: 0, carbsPct: 0, fatPct: 0 };
  }
  const proteinPct = Math.round((proteinKcal / total) * 100);
  const carbsPct = Math.round((carbsKcal / total) * 100);
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct);
  return { proteinPct, carbsPct, fatPct };
}

export function computeHomeCookedPct(homeMeals: number, totalMeals: number): number {
  if (totalMeals <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, homeMeals) / totalMeals) * 100));
}

export function computeHabitCompletionPct(
  doneCount: number,
  scheduledCount: number,
): number {
  if (scheduledCount <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, doneCount) / scheduledCount) * 100));
}

export function formatWeekRangeLabel(weekStartIso: string): string {
  const weekEndIso = shiftIsoDate(weekStartIso, 6);
  const startDt = new Date(`${weekStartIso}T00:00:00Z`);
  const endDt = new Date(`${weekEndIso}T00:00:00Z`);
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    return weekStartIso;
  }

  const startMonth = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(startDt);
  const endMonth = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(endDt);

  const startDay = startDt.getUTCDate();
  const endDay = endDt.getUTCDate();

  if (startMonth === endMonth) {
    return `${startMonth} ${startDay} to ${endDay}`;
  }
  return `${startMonth} ${startDay} to ${endMonth} ${endDay}`;
}

export function formatSleepDurationShort(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours) || hours <= 0) return '—';
  const wholeHours = Math.floor(hours);
  const mins = Math.round((hours - wholeHours) * 60);
  if (mins === 60) return `${wholeHours + 1} h 0 m`;
  return `${wholeHours} h ${mins} m`;
}

export function buildWeekSummaryHeading(stats: WeeklyReviewStats): {
  headline: string;
  badge: string;
} {
  const habitPct = computeHabitCompletionPct(
    stats.habit_done_count,
    stats.habit_scheduled_count,
  );
  const activeSignals =
    (stats.logging_days >= 4 ? 1 : 0) +
    (stats.workouts_count >= 2 ? 1 : 0) +
    (habitPct >= 70 ? 1 : 0) +
    (stats.water_days >= 4 ? 1 : 0);

  if (
    stats.logging_days === 0 &&
    stats.workouts_count === 0 &&
    stats.habit_done_count === 0
  ) {
    return { headline: 'Fresh slate', badge: 'Ready when you are' };
  }
  if (activeSignals >= 3) {
    return { headline: 'Solid week!', badge: 'On track' };
  }
  if (activeSignals >= 1) {
    return { headline: 'Steady progress', badge: 'Building momentum' };
  }
  return { headline: 'Small steps count', badge: 'Keep going' };
}

/**
 * Deterministic, encouraging fallback insights used when Gemini is unavailable or quota-limited.
 */
export function buildFallbackWeeklyInsights(
  stats: WeeklyReviewStats,
): WeeklyReviewInsights {
  const insights: string[] = [];
  const homePct = computeHomeCookedPct(stats.home_meals, stats.total_meals);
  const habitPct = computeHabitCompletionPct(
    stats.habit_done_count,
    stats.habit_scheduled_count,
  );

  if (stats.logging_days > 0) {
    insights.push(
      `You logged meals on ${stats.logging_days} of 7 days with an average of ${Math.round(stats.avg_kcal).toLocaleString()} kcal and ${Math.round(stats.avg_protein_g)} g protein per logged day.`,
    );
  } else {
    insights.push(
      'Logging even one meal a day builds helpful awareness without adding pressure.',
    );
  }

  if (stats.workouts_count > 0) {
    insights.push(
      `You completed ${stats.workouts_count} ${stats.workouts_count === 1 ? 'workout' : 'workouts'} this week${stats.workout_minutes > 0 ? ` (${stats.workout_minutes} min total)` : ''}. Consistency beats intensity.`,
    );
  } else if (habitPct > 0) {
    insights.push(
      `You checked off ${habitPct}% of your scheduled habits this week — small daily wins add up quickly.`,
    );
  } else {
    insights.push(
      'Scheduling two short movement sessions or one simple habit check-in makes next week easier to win.',
    );
  }

  if (stats.total_meals > 0 && homePct >= 50) {
    insights.push(
      `Cooking ${homePct}% of your logged meals at home kept your nutrition steady and predictable.`,
    );
  } else if (stats.water_days > 0) {
    insights.push(
      `You hit your daily water goal on ${stats.water_days} ${stats.water_days === 1 ? 'day' : 'days'} — steady hydration supports energy and recovery.`,
    );
  } else {
    insights.push(
      'Adding a quick glass of water right after waking up is an easy anchor for hydration.',
    );
  }

  let focus_title = 'Log meals on at least 5 days next week';
  let focus_metric: ChallengeMetric = 'logging_days';
  let focus_target = 5;

  if (stats.water_days < 4) {
    focus_title = 'Hit your water goal on 5 days next week';
    focus_metric = 'water_days';
    focus_target = 5;
  } else if (stats.workouts_count < 3) {
    focus_title = 'Complete 3 workouts next week';
    focus_metric = 'workouts';
    focus_target = 3;
  } else if (homePct < 70) {
    focus_title = 'Cook 8 home-cooked meals next week';
    focus_metric = 'home_meals';
    focus_target = 8;
  }

  return {
    insights: insights.slice(0, 3),
    focus_title,
    focus_metric,
    focus_target,
    source: 'fallback',
  };
}
