import { describe, expect, it } from 'vitest';
import {
  computeCheckinCorrelations,
  MIN_DAYS_FOR_CORRELATIONS,
  type CheckinCorrelationEntry,
} from '@/lib/nutrition';

function makeDay(
  day: number,
  sleep: number,
  energy: number,
  mood: number,
  stress: number,
): CheckinCorrelationEntry {
  const dd = String(day).padStart(2, '0');
  return {
    log_date: `2026-12-${dd}`,
    sleep_hours: sleep,
    energy,
    mood,
    stress,
  };
}

describe('check-in correlations', () => {
  it('stays locked until 14 distinct days are logged', () => {
    const entries = Array.from({ length: 13 }, (_, idx) =>
      makeDay(idx + 1, 7.5, 4, 4, 2),
    );
    const result = computeCheckinCorrelations(entries);

    expect(result.ready).toBe(false);
    expect(result.daysLogged).toBe(13);
    expect(result.daysRemaining).toBe(MIN_DAYS_FOR_CORRELATIONS - 13);
    expect(result.insights).toEqual([]);
  });

  it('surfaces sleep, energy, mood, and stress insights once 14+ days are logged', () => {
    const entries: CheckinCorrelationEntry[] = [
      // 7 well-slept days (>= 7h): high energy & mood, low stress
      ...Array.from({ length: 7 }, (_, i) => makeDay(i + 1, 8, 4.5, 4.4, 1.8)),
      // 7 shorter-sleep days (< 7h): lower energy & mood, higher stress
      ...Array.from({ length: 7 }, (_, i) => makeDay(i + 8, 5.5, 2.7, 3.0, 3.6)),
    ];

    const result = computeCheckinCorrelations(entries);
    expect(result.ready).toBe(true);
    expect(result.daysLogged).toBe(14);
    expect(result.daysRemaining).toBe(0);
    expect(result.insights.map((i) => i.id)).toEqual(
      expect.arrayContaining(['sleep-energy', 'sleep-mood', 'sleep-stress']),
    );
  });

  it('returns a neutral steady summary when metrics are consistent across 14+ days', () => {
    const entries = Array.from({ length: 14 }, (_, i) => makeDay(i + 1, 7.5, 4, 4, 2));
    const result = computeCheckinCorrelations(entries);

    expect(result.ready).toBe(true);
    expect(result.insights).toHaveLength(1);
    expect(result.insights[0]?.id).toBe('steady-summary');
  });
});
