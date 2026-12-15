'use client';

import {
  dailyCheckinSchema,
  type DailyCheckinInput,
} from '@/features/checkins/schemas';
import type { CheckinsOverviewData } from '@/features/checkins/types';
import { shiftIsoDate } from '@/lib/nutrition';
import { enqueueMutation } from '@/lib/offline/queue';
import { isLikelyNetworkError } from '@/lib/offline/sync';
import { createClient } from '@/lib/supabase/client';
import { generateUuid } from '@/lib/utils/uuid';
import type { DailyCheckin } from '@/types';

const CHECKINS_SNAPSHOT_PREFIX = 'sprout_checkins_v1_';
const CHECKINS_LOOKBACK_DAYS = 90;

function getCheckinsSnapshotKey(userId: string): string {
  return `${CHECKINS_SNAPSHOT_PREFIX}${userId}`;
}

export function saveCheckinsSnapshot(
  userId: string,
  data: CheckinsOverviewData,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCheckinsSnapshotKey(userId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function readCheckinsSnapshot(userId: string): CheckinsOverviewData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getCheckinsSnapshotKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as CheckinsOverviewData;
  } catch {
    return null;
  }
}

function normalizeCheckin(row: DailyCheckin): DailyCheckin {
  return {
    ...row,
    sleep_hours: row.sleep_hours !== null ? Number(row.sleep_hours) : null,
    mood: row.mood !== null ? Number(row.mood) : null,
    energy: row.energy !== null ? Number(row.energy) : null,
    stress: row.stress !== null ? Number(row.stress) : null,
    steps: row.steps !== null ? Number(row.steps) : null,
  };
}

export async function getCheckinsOverviewClient(
  userId: string,
  todayIso: string,
): Promise<CheckinsOverviewData> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (
      readCheckinsSnapshot(userId) ?? {
        todayCheckin: null,
        history: [],
      }
    );
  }

  const supabase = createClient();
  const sinceIso = shiftIsoDate(todayIso, -CHECKINS_LOOKBACK_DAYS);

  try {
    const { data, error } = await supabase
      .from('daily_checkins')
      .select('*')
      .eq('user_id', userId)
      .gte('log_date', sinceIso)
      .order('log_date', { ascending: false });

    if (error) throw new Error(error.message);

    const history = ((data ?? []) as DailyCheckin[]).map(normalizeCheckin);
    const todayCheckin = history.find((c) => c.log_date === todayIso) ?? null;
    const overview: CheckinsOverviewData = { todayCheckin, history };
    saveCheckinsSnapshot(userId, overview);
    return overview;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      const cached = readCheckinsSnapshot(userId);
      if (cached) return cached;
    }
    throw err;
  }
}

export async function upsertDailyCheckinWithOffline(
  userId: string,
  input: DailyCheckinInput,
): Promise<{ queued: boolean; checkin: DailyCheckin }> {
  const parsed = dailyCheckinSchema.parse(input);
  const createdAt = new Date().toISOString();
  const checkin: DailyCheckin = {
    id: parsed.id,
    user_id: userId,
    log_date: parsed.logDate,
    sleep_hours: parsed.sleepHours,
    bed_time: parsed.bedTime,
    wake_time: parsed.wakeTime,
    mood: parsed.mood,
    energy: parsed.energy,
    stress: parsed.stress,
    steps: parsed.steps,
    note: parsed.note,
    is_rest_day: parsed.isRestDay,
    is_sick_day: parsed.isSickDay,
    created_at: createdAt,
  };

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('daily_checkins').upsert(
        {
          id: parsed.id,
          user_id: userId,
          log_date: parsed.logDate,
          sleep_hours: parsed.sleepHours,
          bed_time: parsed.bedTime,
          wake_time: parsed.wakeTime,
          mood: parsed.mood,
          energy: parsed.energy,
          stress: parsed.stress,
          steps: parsed.steps,
          note: parsed.note,
          is_rest_day: parsed.isRestDay,
          is_sick_day: parsed.isSickDay,
        },
        { onConflict: 'user_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return { queued: false, checkin };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'upsert_daily_checkin',
    createdAt,
    retryCount: 0,
    payload: {
      id: parsed.id,
      logDate: parsed.logDate,
      sleepHours: parsed.sleepHours,
      bedTime: parsed.bedTime,
      wakeTime: parsed.wakeTime,
      mood: parsed.mood,
      energy: parsed.energy,
      stress: parsed.stress,
      steps: parsed.steps,
      note: parsed.note,
      isRestDay: parsed.isRestDay,
      isSickDay: parsed.isSickDay,
    },
  });
  return { queued: true, checkin };
}
