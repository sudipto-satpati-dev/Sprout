import 'server-only';

import type { CheckinsOverviewData } from '@/features/checkins/types';
import { shiftIsoDate } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';
import type { DailyCheckin } from '@/types';

const CHECKINS_LOOKBACK_DAYS = 90;

export async function getCheckinsOverviewServer(
  userId: string,
  todayIso: string,
): Promise<CheckinsOverviewData> {
  const supabase = await createClient();
  const sinceIso = shiftIsoDate(todayIso, -CHECKINS_LOOKBACK_DAYS);

  const { data } = await supabase
    .from('daily_checkins')
    .select('*')
    .eq('user_id', userId)
    .gte('log_date', sinceIso)
    .order('log_date', { ascending: false });

  const history: DailyCheckin[] = ((data ?? []) as DailyCheckin[]).map((row) => ({
    ...row,
    sleep_hours: row.sleep_hours !== null ? Number(row.sleep_hours) : null,
    mood: row.mood !== null ? Number(row.mood) : null,
    energy: row.energy !== null ? Number(row.energy) : null,
    stress: row.stress !== null ? Number(row.stress) : null,
    steps: row.steps !== null ? Number(row.steps) : null,
  }));

  const todayCheckin = history.find((c) => c.log_date === todayIso) ?? null;
  return { todayCheckin, history };
}
