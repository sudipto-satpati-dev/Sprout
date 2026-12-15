import { describe, expect, it } from 'vitest';
import {
  buildHabitHeatmap,
  computeHabitStreak,
  computeOverallHabitStreak,
  type HabitLogEntry,
  type HabitStreakConfig,
} from '@/lib/nutrition';

const DAILY_BOOL_HABIT: HabitStreakConfig = {
  id: 'h-daily',
  kind: 'boolean',
  target_value: null,
  schedule: { type: 'daily' },
  created_at: '2026-12-01T00:00:00Z',
};

describe('habit streak engine', () => {
  it('computes daily streak with grace period for today before midnight', () => {
    const logs: HabitLogEntry[] = [
      { log_date: '2026-12-13', value: 1, status: 'done' },
      { log_date: '2026-12-14', value: 1, status: 'done' },
      { log_date: '2026-12-15', value: 1, status: 'done' },
    ];

    const summary = computeHabitStreak(DAILY_BOOL_HABIT, logs, {
      todayIso: '2026-12-16',
    });

    expect(summary.currentStreak).toBe(3);
    expect(summary.bestStreak).toBe(3);
    expect(summary.completedToday).toBe(false);
    expect(summary.unit).toBe('days');
  });

  it('handles timezone edge cases around midnight accurately', () => {
    const logs: HabitLogEntry[] = [
      { log_date: '2026-12-14', value: 1, status: 'done' },
      { log_date: '2026-12-15', value: 1, status: 'done' },
    ];

    // Same UTC instant: 2026-12-16T20:00:00Z
    // In New York (UTC-5), it is Dec 16 15:00 -> Dec 16 is still in progress -> streak = 2
    const nyNow = new Date('2026-12-16T20:00:00Z');
    const nySummary = computeHabitStreak(DAILY_BOOL_HABIT, logs, {
      timezone: 'America/New_York',
      now: nyNow,
    });
    expect(nySummary.currentStreak).toBe(2);

    // In Kolkata (UTC+5:30), it is Dec 17 01:30 -> Dec 16 already ended without log -> streak = 0
    const istSummary = computeHabitStreak(DAILY_BOOL_HABIT, logs, {
      timezone: 'Asia/Kolkata',
      now: nyNow,
    });
    expect(istSummary.currentStreak).toBe(0);
    expect(istSummary.bestStreak).toBe(2);

    // Exact midnight boundary in IST (18:29:59Z = 23:59:59 IST Dec 16 vs 18:30:01Z = 00:00:01 IST Dec 17)
    const beforeMidnightIst = new Date('2026-12-16T18:29:59Z');
    const afterMidnightIst = new Date('2026-12-16T18:30:01Z');
    expect(
      computeHabitStreak(DAILY_BOOL_HABIT, logs, {
        timezone: 'Asia/Kolkata',
        now: beforeMidnightIst,
      }).currentStreak,
    ).toBe(2);
    expect(
      computeHabitStreak(DAILY_BOOL_HABIT, logs, {
        timezone: 'Asia/Kolkata',
        now: afterMidnightIst,
      }).currentStreak,
    ).toBe(0);

    // Exact midnight boundary in Los Angeles (PST UTC-8: 07:59:59Z Dec 17 vs 08:00:01Z Dec 17)
    const beforeMidnightLa = new Date('2026-12-17T07:59:59Z');
    const afterMidnightLa = new Date('2026-12-17T08:00:01Z');
    expect(
      computeHabitStreak(DAILY_BOOL_HABIT, logs, {
        timezone: 'America/Los_Angeles',
        now: beforeMidnightLa,
      }).currentStreak,
    ).toBe(2);
    expect(
      computeHabitStreak(DAILY_BOOL_HABIT, logs, {
        timezone: 'America/Los_Angeles',
        now: afterMidnightLa,
      }).currentStreak,
    ).toBe(0);
  });

  it('preserves streaks across rest days and sick days without inflating count', () => {
    const logs: HabitLogEntry[] = [
      { log_date: '2026-12-12', value: 1, status: 'done' },
      { log_date: '2026-12-13', value: 1, status: 'done' },
      // Dec 14 protected via daily_checkins
      // Dec 15 protected via habit_logs.status = 'skipped_protected'
      { log_date: '2026-12-15', value: 0, status: 'skipped_protected' },
      { log_date: '2026-12-16', value: 1, status: 'done' },
    ];

    const protectedDates = new Set(['2026-12-14']);
    const summary = computeHabitStreak(DAILY_BOOL_HABIT, logs, {
      todayIso: '2026-12-16',
      protectedDates,
    });

    // 3 completed days bridged across 2 protected days
    expect(summary.currentStreak).toBe(3);
    expect(summary.bestStreak).toBe(3);
    expect(summary.completedToday).toBe(true);

    // If today (Dec 17) is a rest day and not completed, streak stays 3 and protectedToday is true
    const nextDayProtected = computeHabitStreak(DAILY_BOOL_HABIT, logs, {
      todayIso: '2026-12-17',
      protectedDates: new Set(['2026-12-14', '2026-12-17']),
    });
    expect(nextDayProtected.currentStreak).toBe(3);
    expect(nextDayProtected.protectedToday).toBe(true);
  });

  it('supports specific weekday schedules (Mon/Wed/Fri) without breaking on off-days', () => {
    const mwfHabit: HabitStreakConfig = {
      id: 'h-mwf',
      kind: 'boolean',
      target_value: null,
      schedule: { type: 'weekdays', days: [1, 3, 5] }, // Mon, Wed, Fri
    };

    // 2026-12-14 = Mon, 2026-12-16 = Wed, 2026-12-18 = Fri
    const logs: HabitLogEntry[] = [
      { log_date: '2026-12-14', value: 1, status: 'done' },
      { log_date: '2026-12-16', value: 1, status: 'done' },
      { log_date: '2026-12-18', value: 1, status: 'done' },
    ];

    const intact = computeHabitStreak(mwfHabit, logs, { todayIso: '2026-12-19' });
    expect(intact.currentStreak).toBe(3);
    expect(intact.scheduledToday).toBe(false); // Saturday

    // Missing Wednesday resets streak
    const missedWed = computeHabitStreak(
      mwfHabit,
      [
        { log_date: '2026-12-14', value: 1, status: 'done' },
        { log_date: '2026-12-18', value: 1, status: 'done' },
      ],
      { todayIso: '2026-12-19' },
    );
    expect(missedWed.currentStreak).toBe(1);
  });

  it('counts weekly_count streaks in days starting from the first completed day', () => {
    const threePerWeek: HabitStreakConfig = {
      id: 'h-3x',
      kind: 'boolean',
      target_value: null,
      schedule: { type: 'weekly_count', count: 3 },
    };

    // Doing it today for the first time starts the streak at 1 day
    const firstDay = computeHabitStreak(
      threePerWeek,
      [{ log_date: '2026-12-16', value: 1, status: 'done' }],
      { todayIso: '2026-12-16' },
    );
    expect(firstDay.unit).toBe('days');
    expect(firstDay.currentStreak).toBe(1);

    // Week 1: Dec 7-13 (Mon-Sun), 3 completions
    // Week 2: Dec 14-20 (Mon-Sun), 2 completions + 1 sick day on Dec 16
    const logs: HabitLogEntry[] = [
      { log_date: '2026-12-07', value: 1, status: 'done' },
      { log_date: '2026-12-09', value: 1, status: 'done' },
      { log_date: '2026-12-12', value: 1, status: 'done' },
      { log_date: '2026-12-14', value: 1, status: 'done' },
      { log_date: '2026-12-15', value: 1, status: 'done' },
    ];

    const summary = computeHabitStreak(threePerWeek, logs, {
      todayIso: '2026-12-18',
      protectedDates: new Set(['2026-12-16']),
    });
    expect(summary.unit).toBe('days');
    expect(summary.currentStreak).toBe(5);
    expect(summary.weeklyProgress).toEqual({ done: 2, target: 3, protected: 1 });
  });

  it('requires numeric habits to meet target_value to count toward streak', () => {
    const stepsHabit: HabitStreakConfig = {
      id: 'h-steps',
      kind: 'numeric',
      target_value: 8000,
      schedule: { type: 'daily' },
    };

    const logs: HabitLogEntry[] = [
      { log_date: '2026-12-14', value: 8500, status: 'done' },
      { log_date: '2026-12-15', value: 6200, status: 'done' }, // below 8000
      { log_date: '2026-12-16', value: 8000, status: 'done' },
    ];

    const summary = computeHabitStreak(stepsHabit, logs, { todayIso: '2026-12-16' });
    expect(summary.currentStreak).toBe(1);
    expect(summary.bestStreak).toBe(1);
    expect(summary.completedToday).toBe(true);
  });

  it('computes overall habit streak and month heatmap cells', () => {
    const logsMap = new Map<string, HabitLogEntry[]>([
      [
        'h-daily',
        [
          { log_date: '2026-12-13', value: 1, status: 'done' },
          { log_date: '2026-12-15', value: 1, status: 'done' },
        ],
      ],
    ]);

    const overall = computeOverallHabitStreak([DAILY_BOOL_HABIT], logsMap, {
      todayIso: '2026-12-16',
      protectedDates: new Set(['2026-12-14']),
    });
    expect(overall).toBe(2);

    const cells = buildHabitHeatmap({
      year: 2026,
      monthIndex0: 11, // December
      habit: DAILY_BOOL_HABIT,
      logs: logsMap.get('h-daily') ?? [],
      todayIso: '2026-12-16',
      protectedDates: new Set(['2026-12-14']),
    });

    const dec14 = cells.find((c) => c.date === '2026-12-14');
    const dec15 = cells.find((c) => c.date === '2026-12-15');
    const dec18 = cells.find((c) => c.date === '2026-12-18');
    expect(dec14?.status).toBe('protected');
    expect(dec15?.status).toBe('done');
    expect(dec18?.status).toBe('future');
  });
});
