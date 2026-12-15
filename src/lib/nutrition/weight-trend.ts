import type { Goal } from './constants';
import { shiftIsoDate } from './date';

export const DEFAULT_EWMA_WINDOW_DAYS = 7;
export const DEFAULT_EWMA_ALPHA = 2 / (DEFAULT_EWMA_WINDOW_DAYS + 1); // 0.25

export type WeightRange = '1M' | '3M' | '6M' | 'ALL';

export interface WeightEntryInput {
  log_date: string;
  weight_kg: number;
}

export interface WeightTrendPoint {
  log_date: string;
  raw_kg: number;
  trend_kg: number;
}

export interface BmiResult {
  bmi: number;
  category: 'underweight' | 'typical' | 'above_typical' | 'high';
  label: string;
}

export interface WeightGoalProgress {
  progressPct: number;
  remainingKg: number;
  direction: Goal;
  isReached: boolean;
}

function round2(value: number): number {
  return Math.round((value + 1e-9) * 100) / 100;
}

function round1Local(value: number): number {
  return Math.round((value + 1e-9) * 10) / 10;
}

function isoDateDiffDays(earlierIso: string, laterIso: string): number {
  const [y1, m1, d1] = earlierIso.split('-').map(Number);
  const [y2, m2, d2] = laterIso.split('-').map(Number);
  const t1 = Date.UTC(y1 ?? 1970, (m1 ?? 1) - 1, d1 ?? 1);
  const t2 = Date.UTC(y2 ?? 1970, (m2 ?? 1) - 1, d2 ?? 1);
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * Computes a time-aware Exponentially Weighted Moving Average (EWMA) over weight logs.
 * When entries are daily (gapDays = 1), uses `alpha` directly. When days are skipped,
 * scales decay by `1 - (1 - alpha)^gapDays` so multi-day gaps react naturally.
 */
export function computeWeightEwmaTrend(
  entries: readonly WeightEntryInput[],
  alpha = DEFAULT_EWMA_ALPHA,
): WeightTrendPoint[] {
  if (entries.length === 0) return [];
  if (alpha <= 0 || alpha > 1) {
    throw new RangeError('EWMA alpha must be in (0, 1]');
  }

  // Deduplicate by log_date (keeping the last entry for any given date) and sort ascending
  const byDate = new Map<string, number>();
  for (const entry of entries) {
    if (!Number.isFinite(entry.weight_kg) || entry.weight_kg <= 0) continue;
    byDate.set(entry.log_date, entry.weight_kg);
  }

  const sorted = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([log_date, weight_kg]) => ({ log_date, weight_kg }));

  const points: WeightTrendPoint[] = [];
  for (const item of sorted) {
    const prev = points[points.length - 1];
    if (!prev) {
      points.push({
        log_date: item.log_date,
        raw_kg: round2(item.weight_kg),
        trend_kg: round2(item.weight_kg),
      });
      continue;
    }

    const gapDays = Math.max(1, isoDateDiffDays(prev.log_date, item.log_date));
    const effectiveAlpha =
      gapDays === 1 ? alpha : Math.min(1, 1 - Math.pow(1 - alpha, gapDays));
    const trend = prev.trend_kg + effectiveAlpha * (item.weight_kg - prev.trend_kg);

    points.push({
      log_date: item.log_date,
      raw_kg: round2(item.weight_kg),
      trend_kg: round2(trend),
    });
  }

  return points;
}

export function filterWeightTrendByRange(
  points: readonly WeightTrendPoint[],
  range: WeightRange,
  todayIso: string,
): WeightTrendPoint[] {
  if (range === 'ALL' || points.length === 0) return [...points];
  const daysBack = range === '1M' ? 30 : range === '3M' ? 90 : 180;
  const cutoff = shiftIsoDate(todayIso, -daysBack);
  return points.filter((p) => p.log_date >= cutoff);
}

/**
 * Returns the smoothed weekly weight change (latest trend minus ~7 days ago trend).
 */
export function computeWeeklyTrendDelta(
  points: readonly WeightTrendPoint[],
  todayIso: string,
): number | null {
  if (points.length < 2) return null;
  const latest = points[points.length - 1];
  if (!latest) return null;

  const sevenDaysAgo = shiftIsoDate(todayIso, -7);
  let reference: WeightTrendPoint | undefined;
  for (let i = points.length - 2; i >= 0; i--) {
    const candidate = points[i];
    if (candidate && candidate.log_date <= sevenDaysAgo) {
      reference = candidate;
      break;
    }
  }

  const baseline = reference ?? points[0];
  if (!baseline || baseline.log_date === latest.log_date) return null;

  return round1Local(latest.trend_kg - baseline.trend_kg);
}

export function computeBmi(weightKg: number, heightCm: number): BmiResult | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm)) return null;
  if (weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  const bmi = round1Local(weightKg / (heightM * heightM));

  if (bmi < 18.5) {
    return { bmi, category: 'underweight', label: 'Below typical range' };
  }
  if (bmi < 25) {
    return { bmi, category: 'typical', label: 'In typical range' };
  }
  if (bmi < 30) {
    return { bmi, category: 'above_typical', label: 'Above typical range' };
  }
  return { bmi, category: 'high', label: 'Well above typical range' };
}

export function computeWeightGoalProgress(params: {
  startKg: number | null;
  currentKg: number | null;
  targetKg: number | null;
  goal: Goal | null;
}): WeightGoalProgress | null {
  const { startKg, currentKg, targetKg, goal } = params;
  if (currentKg === null || targetKg === null) return null;
  if (!Number.isFinite(currentKg) || !Number.isFinite(targetKg)) return null;

  const start = startKg !== null && Number.isFinite(startKg) ? startKg : currentKg;
  const effectiveGoal: Goal =
    goal ?? (targetKg < start ? 'lose' : targetKg > start ? 'gain' : 'maintain');

  const remainingKg = round1Local(Math.abs(currentKg - targetKg));

  if (effectiveGoal === 'maintain') {
    const diff = Math.abs(currentKg - targetKg);
    const isReached = diff <= 1;
    const progressPct = isReached ? 100 : Math.max(0, Math.round(100 - (diff - 1) * 15));
    return { progressPct, remainingKg, direction: 'maintain', isReached };
  }

  if (effectiveGoal === 'lose') {
    const isReached = currentKg <= targetKg;
    if (isReached) {
      return { progressPct: 100, remainingKg: 0, direction: 'lose', isReached: true };
    }
    const totalNeeded = start - targetKg;
    if (totalNeeded <= 0) {
      return { progressPct: 0, remainingKg, direction: 'lose', isReached: false };
    }
    const lostSoFar = start - currentKg;
    const pct = Math.min(100, Math.max(0, Math.round((lostSoFar / totalNeeded) * 100)));
    return { progressPct: pct, remainingKg, direction: 'lose', isReached: false };
  }

  // gain
  const isReached = currentKg >= targetKg;
  if (isReached) {
    return { progressPct: 100, remainingKg: 0, direction: 'gain', isReached: true };
  }
  const totalNeeded = targetKg - start;
  if (totalNeeded <= 0) {
    return { progressPct: 0, remainingKg, direction: 'gain', isReached: false };
  }
  const gainedSoFar = currentKg - start;
  const pct = Math.min(100, Math.max(0, Math.round((gainedSoFar / totalNeeded) * 100)));
  return { progressPct: pct, remainingKg, direction: 'gain', isReached: false };
}
