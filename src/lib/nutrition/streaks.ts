import {
  getMonthGridDates,
  getUserLocalDate,
  getWeekDates,
  shiftIsoDate,
} from './date';

export type HabitKind = 'boolean' | 'numeric';
export type HabitLogStatus = 'done' | 'skipped_protected' | 'missed';

export type HabitSchedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] } // 1 (Mon) .. 7 (Sun)
  | { type: 'weekly_count'; count: number };

export interface HabitStreakConfig {
  id: string;
  kind: HabitKind;
  target_value: number | null;
  schedule: unknown;
  created_at?: string | null;
}

export interface HabitLogEntry {
  log_date: string;
  value: number;
  status: HabitLogStatus;
}

export interface HabitStreakSummary {
  currentStreak: number;
  bestStreak: number;
  unit: 'days' | 'weeks';
  completedToday: boolean;
  protectedToday: boolean;
  scheduledToday: boolean;
  completionRate30d: number;
  weeklyProgress: {
    done: number;
    target: number;
    protected: number;
  };
}

export type HeatmapCellStatus =
  | 'done'
  | 'protected'
  | 'partial'
  | 'missed'
  | 'unscheduled'
  | 'future';

export interface HabitHeatmapCell {
  date: string;
  inMonth: boolean;
  status: HeatmapCellStatus;
  intensity: 0 | 1 | 2 | 3 | 4;
  value: number;
}

/**
 * Normalizes raw JSONB schedule values into a safe, strongly-typed HabitSchedule.
 */
export function parseHabitSchedule(raw: unknown): HabitSchedule {
  if (!raw || typeof raw !== 'object') {
    return { type: 'daily' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.type === 'weekdays' && Array.isArray(obj.days)) {
    const validDays = Array.from(
      new Set(
        obj.days
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7),
      ),
    ).sort((a, b) => a - b);
    if (validDays.length > 0) {
      return { type: 'weekdays', days: validDays };
    }
  }
  if (obj.type === 'weekly_count') {
    const count = Number(obj.count);
    if (Number.isInteger(count) && count >= 1 && count <= 7) {
      return { type: 'weekly_count', count };
    }
  }
  return { type: 'daily' };
}

/**
 * Returns ISO weekday 1 (Monday) through 7 (Sunday) for a YYYY-MM-DD date string.
 */
export function getIsoWeekday(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  const day = dt.getUTCDay();
  return day === 0 ? 7 : day;
}

export function isDateScheduledForHabit(
  schedule: HabitSchedule,
  isoDate: string,
): boolean {
  if (schedule.type === 'weekdays') {
    return schedule.days.includes(getIsoWeekday(isoDate));
  }
  return true;
}

export function isHabitLogCompleted(
  habit: Pick<HabitStreakConfig, 'kind' | 'target_value'>,
  log: HabitLogEntry | undefined,
): boolean {
  if (!log || log.status !== 'done') return false;
  if (habit.kind === 'numeric' && habit.target_value && habit.target_value > 0) {
    return Number(log.value) >= Number(habit.target_value);
  }
  return true;
}

function isProtectedDay(
  isoDate: string,
  log: HabitLogEntry | undefined,
  protectedDates?: ReadonlySet<string>,
): boolean {
  return Boolean(protectedDates?.has(isoDate) || log?.status === 'skipped_protected');
}

function buildLogMap(logs: readonly HabitLogEntry[]): Map<string, HabitLogEntry> {
  const map = new Map<string, HabitLogEntry>();
  for (const log of logs) {
    map.set(log.log_date, log);
  }
  return map;
}

function computeWeeklyTargetForWeek(schedule: HabitSchedule): number {
  if (schedule.type === 'weekly_count') return schedule.count;
  if (schedule.type === 'weekdays') return schedule.days.length;
  return 7;
}

/**
 * Computes current & best streak, completion rate, and weekly progress for a habit.
 *
 * Rules:
 * - "Today" is always evaluated in the user's local timezone (`todayIso` or `timezone`).
 * - Before midnight in the user's timezone, an unlogged `todayIso` does NOT break an
 *   ongoing streak accumulated up to yesterday. Once `todayIso` advances past midnight,
 *   an unlogged and unprotected scheduled past day resets the streak.
 * - Rest days and sick days (`daily_checkins.is_rest_day` / `is_sick_day` or
 *   `habit_logs.status === 'skipped_protected'`) bridge streaks without breaking or inflating them.
 */
export function computeHabitStreak(
  habit: HabitStreakConfig,
  logs: readonly HabitLogEntry[],
  options: {
    todayIso?: string;
    timezone?: string | null;
    now?: Date;
    protectedDates?: ReadonlySet<string>;
  } = {},
): HabitStreakSummary {
  const todayIso =
    options.todayIso ?? getUserLocalDate(options.timezone ?? 'UTC', options.now);
  const schedule = parseHabitSchedule(habit.schedule);
  const logByDate = buildLogMap(logs);
  const protectedDates = options.protectedDates;

  const todayLog = logByDate.get(todayIso);
  const completedToday = isHabitLogCompleted(habit, todayLog);
  const protectedToday =
    !completedToday && isProtectedDay(todayIso, todayLog, protectedDates);
  const scheduledToday = isDateScheduledForHabit(schedule, todayIso);

  const currentWeekDates = getWeekDates(todayIso);
  let weekDone = 0;
  let weekProtected = 0;
  for (const d of currentWeekDates) {
    const l = logByDate.get(d);
    if (isHabitLogCompleted(habit, l)) {
      weekDone++;
    } else if (isProtectedDay(d, l, protectedDates)) {
      weekProtected++;
    }
  }
  const weeklyProgress = {
    done: weekDone,
    target: computeWeeklyTargetForWeek(schedule),
    protected: weekProtected,
  };

  // Determine earliest date to inspect
  const candidateDates: string[] = [];
  for (const l of logs) {
    if (l.log_date <= todayIso) candidateDates.push(l.log_date);
  }
  if (protectedDates) {
    for (const d of protectedDates) {
      if (d <= todayIso) candidateDates.push(d);
    }
  }

  if (candidateDates.length === 0) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      unit: schedule.type === 'weekly_count' ? 'weeks' : 'days',
      completedToday,
      protectedToday,
      scheduledToday,
      completionRate30d: 0,
      weeklyProgress,
    };
  }

  candidateDates.sort();
  const minDate = candidateDates[0] ?? todayIso;

  let currentStreak = 0;
  let bestStreak = 0;

  if (schedule.type === 'weekly_count') {
    const firstWeekMonday = getWeekDates(minDate)[0] ?? minDate;
    const currentWeekMonday = currentWeekDates[0] ?? todayIso;
    let runningWeeks = 0;
    let cursorMonday = firstWeekMonday;

    while (cursorMonday <= currentWeekMonday) {
      const weekDays = getWeekDates(cursorMonday);
      let doneInWeek = 0;
      let protectedInWeek = 0;

      for (const d of weekDays) {
        if (d > todayIso) continue;
        const l = logByDate.get(d);
        if (isHabitLogCompleted(habit, l)) {
          doneInWeek++;
        } else if (isProtectedDay(d, l, protectedDates)) {
          protectedInWeek++;
        }
      }

      const isCurrentWeek = cursorMonday === currentWeekMonday;
      if (doneInWeek >= schedule.count) {
        runningWeeks++;
        bestStreak = Math.max(bestStreak, runningWeeks);
      } else if (doneInWeek + protectedInWeek >= schedule.count) {
        if (doneInWeek > 0) {
          runningWeeks++;
          bestStreak = Math.max(bestStreak, runningWeeks);
        }
        // If 0 done and all protected, preserve runningWeeks without incrementing
      } else if (!isCurrentWeek) {
        runningWeeks = 0;
      }

      cursorMonday = shiftIsoDate(cursorMonday, 7);
    }

    currentStreak = runningWeeks;
  } else {
    let runningDays = 0;
    let cursor = minDate;

    while (cursor <= todayIso) {
      const log = logByDate.get(cursor);
      const done = isHabitLogCompleted(habit, log);
      const prot = !done && isProtectedDay(cursor, log, protectedDates);
      const scheduled = isDateScheduledForHabit(schedule, cursor);

      if (done) {
        runningDays++;
        bestStreak = Math.max(bestStreak, runningDays);
      } else if (prot) {
        // Protected rest/sick day bridges the streak without breaking or inflating it
      } else if (scheduled && cursor < todayIso) {
        runningDays = 0;
      }
      // Unscheduled days and todayIso (grace until midnight) do not reset runningDays

      cursor = shiftIsoDate(cursor, 1);
    }

    currentStreak = runningDays;
  }

  // 30-day completion rate (respecting habit creation date if newer than 30 days)
  const thirtyDaysStart = shiftIsoDate(todayIso, -29);
  const createdLocal = habit.created_at
    ? getUserLocalDate(options.timezone ?? 'UTC', new Date(habit.created_at))
    : null;
  const windowStart =
    createdLocal && createdLocal > thirtyDaysStart && createdLocal <= todayIso
      ? createdLocal
      : thirtyDaysStart;

  let completionRate30d = 0;
  if (schedule.type === 'weekly_count') {
    const windowDays = Math.max(
      1,
      Math.round(
        (Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${windowStart}T00:00:00Z`)) /
          86_400_000,
      ) + 1,
    );
    let doneCount = 0;
    let protCount = 0;
    let d = windowStart;
    while (d <= todayIso) {
      const l = logByDate.get(d);
      if (isHabitLogCompleted(habit, l)) doneCount++;
      else if (isProtectedDay(d, l, protectedDates)) protCount++;
      d = shiftIsoDate(d, 1);
    }
    const effectiveWeeks = Math.max(1 / 7, (windowDays - protCount) / 7);
    const expected = Math.max(1, effectiveWeeks * schedule.count);
    completionRate30d = Math.min(100, Math.round((doneCount / expected) * 100));
  } else {
    let scheduledNonProtected = 0;
    let doneCount = 0;
    let d = windowStart;
    while (d <= todayIso) {
      const l = logByDate.get(d);
      const done = isHabitLogCompleted(habit, l);
      const prot = !done && isProtectedDay(d, l, protectedDates);
      if (done) {
        doneCount++;
        scheduledNonProtected++;
      } else if (!prot && isDateScheduledForHabit(schedule, d)) {
        // Don't penalize today if not done yet unless it's the only day and already logged
        if (d < todayIso) {
          scheduledNonProtected++;
        }
      }
      d = shiftIsoDate(d, 1);
    }
    completionRate30d =
      scheduledNonProtected > 0
        ? Math.min(100, Math.round((doneCount / scheduledNonProtected) * 100))
        : doneCount > 0
          ? 100
          : 0;
  }

  return {
    currentStreak,
    bestStreak,
    unit: schedule.type === 'weekly_count' ? 'weeks' : 'days',
    completedToday,
    protectedToday,
    scheduledToday,
    completionRate30d,
    weeklyProgress,
  };
}

/**
 * Computes the user's overall daily consistency streak (consecutive days with >=1 completed
 * habit, bridged by protected rest/sick days, with grace until midnight in user timezone).
 */
export function computeOverallHabitStreak(
  habits: readonly HabitStreakConfig[],
  logsByHabitId: ReadonlyMap<string, readonly HabitLogEntry[]>,
  options: {
    todayIso?: string;
    timezone?: string | null;
    now?: Date;
    protectedDates?: ReadonlySet<string>;
  } = {},
): number {
  if (habits.length === 0) return 0;
  const todayIso =
    options.todayIso ?? getUserLocalDate(options.timezone ?? 'UTC', options.now);

  const doneDates = new Set<string>();
  const protectedOnlyDates = new Set<string>(options.protectedDates ?? []);

  for (const habit of habits) {
    const logs = logsByHabitId.get(habit.id) ?? [];
    for (const log of logs) {
      if (log.log_date > todayIso) continue;
      if (isHabitLogCompleted(habit, log)) {
        doneDates.add(log.log_date);
      } else if (log.status === 'skipped_protected') {
        protectedOnlyDates.add(log.log_date);
      }
    }
  }

  if (doneDates.size === 0) return 0;

  let streak = 0;
  let cursor = todayIso;

  // Grace period for today if not yet done and not protected
  if (!doneDates.has(todayIso) && !protectedOnlyDates.has(todayIso)) {
    cursor = shiftIsoDate(todayIso, -1);
  }

  const earliestDone = Array.from(doneDates).sort()[0] ?? todayIso;
  while (cursor >= earliestDone) {
    if (doneDates.has(cursor)) {
      streak++;
    } else if (protectedOnlyDates.has(cursor)) {
      // Protected day preserves streak
    } else {
      break;
    }
    cursor = shiftIsoDate(cursor, -1);
  }

  return streak;
}

/**
 * Builds a Monday-first calendar month heatmap for a single habit.
 */
export function buildHabitHeatmap(params: {
  year: number;
  monthIndex0: number;
  habit: HabitStreakConfig;
  logs: readonly HabitLogEntry[];
  todayIso: string;
  protectedDates?: ReadonlySet<string>;
}): HabitHeatmapCell[] {
  const { year, monthIndex0, habit, logs, todayIso, protectedDates } = params;
  const grid = getMonthGridDates(year, monthIndex0);
  const schedule = parseHabitSchedule(habit.schedule);
  const logByDate = buildLogMap(logs);

  return grid.map(({ date, inMonth }) => {
    const log = logByDate.get(date);
    const value = log ? Number(log.value) : 0;

    if (date > todayIso) {
      return { date, inMonth, status: 'future', intensity: 0, value: 0 };
    }

    if (isHabitLogCompleted(habit, log)) {
      let intensity: 1 | 2 | 3 | 4 = 4;
      if (habit.kind === 'numeric' && habit.target_value && habit.target_value > 0) {
        const ratio = value / habit.target_value;
        intensity = ratio >= 1.25 ? 4 : 3;
      }
      return { date, inMonth, status: 'done', intensity, value };
    }

    if (isProtectedDay(date, log, protectedDates)) {
      return { date, inMonth, status: 'protected', intensity: 1, value };
    }

    if (
      habit.kind === 'numeric' &&
      habit.target_value &&
      habit.target_value > 0 &&
      value > 0
    ) {
      const ratio = value / habit.target_value;
      const intensity: 1 | 2 = ratio >= 0.5 ? 2 : 1;
      return { date, inMonth, status: 'partial', intensity, value };
    }

    if (!isDateScheduledForHabit(schedule, date)) {
      return { date, inMonth, status: 'unscheduled', intensity: 0, value: 0 };
    }

    return {
      date,
      inMonth,
      status: date === todayIso ? 'unscheduled' : 'missed',
      intensity: 0,
      value: 0,
    };
  });
}
