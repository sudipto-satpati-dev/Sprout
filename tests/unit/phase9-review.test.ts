import { describe, expect, it } from 'vitest';
import {
  buildFallbackWeeklyInsights,
  buildWeekSummaryHeading,
  computeHabitCompletionPct,
  computeHomeCookedPct,
  computeMacroSplitPercentages,
  formatSleepDurationShort,
  formatWeekRangeLabel,
  type WeeklyReviewStats,
} from '@/lib/nutrition';

const SAMPLE_STATS: WeeklyReviewStats = {
  week_start: '2026-03-02',
  week_end: '2026-03-08',
  calorie_target: 2100,
  water_target_ml: 2500,
  avg_kcal: 2080,
  avg_protein_g: 145,
  avg_carbs_g: 228,
  avg_fat_g: 65,
  avg_fiber_g: 28,
  logging_days: 6,
  days_on_target: 5,
  total_meals: 18,
  home_meals: 14,
  workouts_count: 4,
  workout_minutes: 185,
  water_days: 5,
  avg_sleep_hours: 7.42,
  avg_mood: 4.1,
  avg_energy: 4.0,
  weight_delta_kg: -0.4,
  habit_done_count: 24,
  habit_scheduled_count: 28,
  daily_calories: [],
};

describe('Weekly review pure helpers', () => {
  it('computes macro split percentages summing to 100', () => {
    const pct = computeMacroSplitPercentages(145, 228, 65);
    expect(pct.proteinPct + pct.carbsPct + pct.fatPct).toBe(100);
    expect(pct.proteinPct).toBe(28);
    expect(pct.carbsPct).toBe(44);
    expect(pct.fatPct).toBe(28);

    expect(computeMacroSplitPercentages(0, 0, 0)).toEqual({
      proteinPct: 0,
      carbsPct: 0,
      fatPct: 0,
    });
  });

  it('computes home-cooked and habit completion percentages safely', () => {
    expect(computeHomeCookedPct(14, 18)).toBe(78);
    expect(computeHomeCookedPct(0, 0)).toBe(0);
    expect(computeHabitCompletionPct(24, 28)).toBe(86);
    expect(computeHabitCompletionPct(10, 0)).toBe(0);
  });

  it('formats week ranges across same month and cross-month boundaries', () => {
    expect(formatWeekRangeLabel('2026-03-02')).toBe('Mar 2 to 8');
    expect(formatWeekRangeLabel('2026-03-30')).toBe('Mar 30 to Apr 5');
  });

  it('formats sleep durations cleanly', () => {
    expect(formatSleepDurationShort(7.42)).toBe('7 h 25 m');
    expect(formatSleepDurationShort(null)).toBe('—');
    expect(formatSleepDurationShort(0)).toBe('—');
  });

  it('builds encouraging summary headings and non-shaming fallback insights', () => {
    expect(buildWeekSummaryHeading(SAMPLE_STATS)).toEqual({
      headline: 'Solid week!',
      badge: 'On track',
    });

    const fallback = buildFallbackWeeklyInsights(SAMPLE_STATS);
    expect(fallback.source).toBe('fallback');
    expect(fallback.insights).toHaveLength(3);
    expect(fallback.focus_title.length).toBeGreaterThan(5);
  });
});
