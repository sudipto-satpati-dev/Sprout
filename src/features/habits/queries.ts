'use client';

import { emitActivityEventClient } from '@/features/groups/activity';
import {
  habitFormSchema,
  habitLogMutationSchema,
  type HabitFormInput,
  type HabitLogMutationInput,
} from '@/features/habits/schemas';
import type { HabitsOverviewData } from '@/features/habits/types';
import { shiftIsoDate } from '@/lib/nutrition';
import { enqueueMutation } from '@/lib/offline/queue';
import { isLikelyNetworkError } from '@/lib/offline/sync';
import { createClient } from '@/lib/supabase/client';
import { generateUuid } from '@/lib/utils/uuid';
import type { DailyCheckin, Habit, HabitLog } from '@/types';

const HABITS_SNAPSHOT_PREFIX = 'sprout_habits_v1_';
const HABIT_HISTORY_LOOKBACK_DAYS = 180;

function getHabitsSnapshotKey(userId: string): string {
  return `${HABITS_SNAPSHOT_PREFIX}${userId}`;
}

export function saveHabitsSnapshot(userId: string, data: HabitsOverviewData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getHabitsSnapshotKey(userId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function readHabitsSnapshot(userId: string): HabitsOverviewData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getHabitsSnapshotKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as HabitsOverviewData;
  } catch {
    return null;
  }
}

function normalizeHabit(row: Habit): Habit {
  return {
    ...row,
    target_value: row.target_value !== null ? Number(row.target_value) : null,
  };
}

function normalizeHabitLog(row: HabitLog): HabitLog {
  return {
    ...row,
    value: Number(row.value),
  };
}

export async function getHabitsOverviewClient(
  userId: string,
  todayIso: string,
): Promise<HabitsOverviewData> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (
      readHabitsSnapshot(userId) ?? {
        habits: [],
        logs: [],
        protectedDates: [],
        todayCheckin: null,
      }
    );
  }

  const supabase = createClient();
  const sinceIso = shiftIsoDate(todayIso, -HABIT_HISTORY_LOOKBACK_DAYS);

  try {
    const [habitsRes, logsRes, checkinsRes] = await Promise.all([
      supabase
        .from('habits')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('habit_logs')
        .select('*')
        .eq('user_id', userId)
        .gte('log_date', sinceIso)
        .order('log_date', { ascending: false }),
      supabase
        .from('daily_checkins')
        .select('*')
        .eq('user_id', userId)
        .gte('log_date', sinceIso)
        .order('log_date', { ascending: false }),
    ]);

    if (habitsRes.error) throw new Error(habitsRes.error.message);
    if (logsRes.error) throw new Error(logsRes.error.message);
    if (checkinsRes.error) throw new Error(checkinsRes.error.message);

    const checkins = (checkinsRes.data ?? []) as DailyCheckin[];
    const protectedDates = checkins
      .filter((c) => c.is_rest_day || c.is_sick_day)
      .map((c) => c.log_date);
    const todayCheckin = checkins.find((c) => c.log_date === todayIso) ?? null;

    const data: HabitsOverviewData = {
      habits: (habitsRes.data ?? []).map(normalizeHabit),
      logs: (logsRes.data ?? []).map(normalizeHabitLog),
      protectedDates,
      todayCheckin,
    };

    saveHabitsSnapshot(userId, data);
    return data;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      const cached = readHabitsSnapshot(userId);
      if (cached) return cached;
    }
    throw err;
  }
}

export async function createHabitClient(
  userId: string,
  input: HabitFormInput,
): Promise<Habit> {
  const parsed = habitFormSchema.parse(input);
  const supabase = createClient();
  const id = parsed.id ?? generateUuid();

  const { data, error } = await supabase
    .from('habits')
    .insert({
      id,
      user_id: userId,
      name: parsed.name,
      icon: parsed.icon,
      color: parsed.color,
      kind: parsed.kind,
      target_value: parsed.kind === 'numeric' ? parsed.targetValue : null,
      unit: parsed.kind === 'numeric' ? (parsed.unit?.trim() || null) : null,
      schedule: parsed.schedule,
      reminder_time: parsed.reminderTime,
      is_active: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not create habit.');
  }
  return normalizeHabit(data);
}

export async function updateHabitClient(
  userId: string,
  habitId: string,
  input: HabitFormInput,
): Promise<Habit> {
  const parsed = habitFormSchema.parse(input);
  const supabase = createClient();

  const { data, error } = await supabase
    .from('habits')
    .update({
      name: parsed.name,
      icon: parsed.icon,
      color: parsed.color,
      kind: parsed.kind,
      target_value: parsed.kind === 'numeric' ? parsed.targetValue : null,
      unit: parsed.kind === 'numeric' ? (parsed.unit?.trim() || null) : null,
      schedule: parsed.schedule,
      reminder_time: parsed.reminderTime,
    })
    .eq('id', habitId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not update habit.');
  }
  return normalizeHabit(data);
}

export async function deleteHabitClient(
  userId: string,
  habitId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('habits')
    .delete()
    .eq('id', habitId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function upsertHabitLogWithOffline(
  userId: string,
  input: HabitLogMutationInput,
): Promise<{ queued: boolean; log: HabitLog }> {
  const parsed = habitLogMutationSchema.parse(input);
  const createdAt = new Date().toISOString();
  const log: HabitLog = {
    id: parsed.id,
    habit_id: parsed.habitId,
    user_id: userId,
    log_date: parsed.logDate,
    value: parsed.value,
    status: parsed.status,
    created_at: createdAt,
  };

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('habit_logs').upsert(
        {
          id: parsed.id,
          habit_id: parsed.habitId,
          user_id: userId,
          log_date: parsed.logDate,
          value: parsed.value,
          status: parsed.status,
        },
        { onConflict: 'habit_id,log_date' },
      );
      if (error) throw new Error(error.message);
      if (parsed.status === 'done') {
        void emitActivityEventClient(userId, {
          type: 'habit_done',
          visibilityKey: 'habits',
          payload: { log_date: parsed.logDate },
        });
      }
      return { queued: false, log };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'upsert_habit_log',
    createdAt,
    retryCount: 0,
    payload: {
      id: parsed.id,
      habitId: parsed.habitId,
      logDate: parsed.logDate,
      value: parsed.value,
      status: parsed.status,
    },
  });
  return { queued: true, log };
}

export async function deleteHabitLogWithOffline(
  userId: string,
  habitId: string,
  logDate: string,
): Promise<{ queued: boolean }> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('habit_logs')
        .delete()
        .eq('habit_id', habitId)
        .eq('log_date', logDate)
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
      return { queued: false };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'delete_habit_log',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { habitId, logDate },
  });
  return { queued: true };
}
