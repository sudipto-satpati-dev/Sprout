import 'server-only';

import type { HabitsOverviewData } from '@/features/habits/types';
import { shiftIsoDate } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';
import type { DailyCheckin, Habit, HabitLog } from '@/types';

const HABIT_HISTORY_LOOKBACK_DAYS = 180;

export async function getHabitsOverviewServer(
  userId: string,
  todayIso: string,
): Promise<HabitsOverviewData> {
  const supabase = await createClient();
  const sinceIso = shiftIsoDate(todayIso, -HABIT_HISTORY_LOOKBACK_DAYS);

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

  const habits: Habit[] = (habitsRes.data ?? []).map((row) => ({
    ...row,
    target_value: row.target_value !== null ? Number(row.target_value) : null,
  }));

  const logs: HabitLog[] = (logsRes.data ?? []).map((row) => ({
    ...row,
    value: Number(row.value),
  }));

  const checkins = (checkinsRes.data ?? []) as DailyCheckin[];
  const protectedDates = checkins
    .filter((c) => c.is_rest_day || c.is_sick_day)
    .map((c) => c.log_date);
  const todayCheckin = checkins.find((c) => c.log_date === todayIso) ?? null;

  return {
    habits,
    logs,
    protectedDates,
    todayCheckin,
  };
}

export async function getHabitDetailServer(
  userId: string,
  habitId: string,
  todayIso: string,
): Promise<{
  habit: Habit | null;
  logs: HabitLog[];
  protectedDates: string[];
}> {
  const supabase = await createClient();
  const sinceIso = shiftIsoDate(todayIso, -365);

  const [habitRes, logsRes, checkinsRes] = await Promise.all([
    supabase
      .from('habits')
      .select('*')
      .eq('id', habitId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('habit_logs')
      .select('*')
      .eq('habit_id', habitId)
      .eq('user_id', userId)
      .gte('log_date', sinceIso)
      .order('log_date', { ascending: false }),
    supabase
      .from('daily_checkins')
      .select('log_date, is_rest_day, is_sick_day')
      .eq('user_id', userId)
      .gte('log_date', sinceIso),
  ]);

  const habit: Habit | null = habitRes.data
    ? {
        ...habitRes.data,
        target_value:
          habitRes.data.target_value !== null
            ? Number(habitRes.data.target_value)
            : null,
      }
    : null;

  const logs: HabitLog[] = (logsRes.data ?? []).map((row) => ({
    ...row,
    value: Number(row.value),
  }));

  const protectedDates = (checkinsRes.data ?? [])
    .filter((c) => c.is_rest_day || c.is_sick_day)
    .map((c) => c.log_date);

  return { habit, logs, protectedDates };
}
