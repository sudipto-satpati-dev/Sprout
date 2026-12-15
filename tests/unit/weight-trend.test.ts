import { describe, expect, it } from 'vitest';
import {
  computeBmi,
  computeWeeklyTrendDelta,
  computeWeightEwmaTrend,
  computeWeightGoalProgress,
  filterWeightTrendByRange,
} from '@/lib/nutrition';

describe('weight EWMA trend', () => {
  it('computes daily EWMA smoothing from ascending dates', () => {
    const points = computeWeightEwmaTrend([
      { log_date: '2026-12-03', weight_kg: 74.6 },
      { log_date: '2026-12-01', weight_kg: 75.0 },
      { log_date: '2026-12-02', weight_kg: 75.4 },
    ]);

    expect(points).toHaveLength(3);
    expect(points[0]).toEqual({
      log_date: '2026-12-01',
      raw_kg: 75,
      trend_kg: 75,
    });
    // Day 2: 75 + 0.25 * (75.4 - 75) = 75.1
    expect(points[1]?.trend_kg).toBe(75.1);
    // Day 3: 75.1 + 0.25 * (74.6 - 75.1) = 74.975 -> 74.98
    expect(points[2]?.trend_kg).toBe(74.98);
  });

  it('adapts decay smoothly across multi-day gaps', () => {
    const points = computeWeightEwmaTrend([
      { log_date: '2026-12-01', weight_kg: 80 },
      { log_date: '2026-12-08', weight_kg: 78 },
    ]);

    expect(points).toHaveLength(2);
    const second = points[1];
    expect(second).toBeDefined();
    // 7-day gap with alpha=0.25 gives effectiveAlpha = 1 - 0.75^7 ≈ 0.8665
    expect(second!.trend_kg).toBeLessThan(78.5);
    expect(second!.trend_kg).toBeGreaterThan(78.0);
  });

  it('computes weekly trend delta and range filters', () => {
    const points = computeWeightEwmaTrend([
      { log_date: '2026-09-01', weight_kg: 78 },
      { log_date: '2026-12-01', weight_kg: 75 },
      { log_date: '2026-12-09', weight_kg: 74.4 },
      { log_date: '2026-12-16', weight_kg: 74.0 },
    ]);

    expect(filterWeightTrendByRange(points, '1M', '2026-12-16')).toHaveLength(3);
    expect(filterWeightTrendByRange(points, 'ALL', '2026-12-16')).toHaveLength(4);

    const delta = computeWeeklyTrendDelta(points, '2026-12-16');
    expect(delta).not.toBeNull();
    expect(delta!).toBeLessThan(0);
  });

  it('calculates BMI and goal progress across lose/gain/maintain', () => {
    const bmi = computeBmi(74.2, 175);
    expect(bmi).toEqual({
      bmi: 24.2,
      category: 'typical',
      label: 'In typical range',
    });
    expect(computeBmi(0, 175)).toBeNull();

    expect(
      computeWeightGoalProgress({
        startKg: 80,
        currentKg: 74,
        targetKg: 70,
        goal: 'lose',
      }),
    ).toEqual({
      progressPct: 60,
      remainingKg: 4,
      direction: 'lose',
      isReached: false,
    });

    expect(
      computeWeightGoalProgress({
        startKg: 60,
        currentKg: 65,
        targetKg: 65,
        goal: 'gain',
      }),
    ).toEqual({
      progressPct: 100,
      remainingKg: 0,
      direction: 'gain',
      isReached: true,
    });

    expect(
      computeWeightGoalProgress({
        startKg: 70,
        currentKg: 70.4,
        targetKg: 70,
        goal: 'maintain',
      })?.isReached,
    ).toBe(true);
  });
});
