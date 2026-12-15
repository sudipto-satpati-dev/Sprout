import 'server-only';

import {
  createEmptyDiaryDay,
  type DiaryDayData,
  type DiaryItemView,
  type DiaryMealGroup,
  type WaterDayData,
  type WeightSummaryData,
} from '@/features/food/log-types';
import { getUserLocalDate, getWeekDates, round1, shiftIsoDate } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';

export {
  createEmptyDiaryDay,
  type DiaryDayData,
  type DiaryItemView,
  type DiaryMealGroup,
  type WaterDayData,
  type WeightSummaryData,
};

export async function getDiaryDayServer(
  userId: string,
  logDate: string,
): Promise<DiaryDayData> {
  const supabase = await createClient();
  const weekDates = getWeekDates(logDate);
  const weekStart = weekDates[0] ?? logDate;
  const weekEnd = weekDates[6] ?? logDate;

  const [dayLogsRes, weekLogsRes] = await Promise.all([
    supabase
      .from('meal_logs')
      .select('id, meal, is_home_cooked, meal_log_items (*)')
      .eq('user_id', userId)
      .eq('log_date', logDate)
      .order('created_at', { ascending: true }),
    supabase
      .from('meal_logs')
      .select('id, log_date, meal, is_home_cooked, meal_log_items (id)')
      .eq('user_id', userId)
      .gte('log_date', weekStart)
      .lte('log_date', weekEnd),
  ]);

  const result = createEmptyDiaryDay(logDate);

  for (const log of dayLogsRes.data ?? []) {
    const mealGroup = result.meals[log.meal];
    mealGroup.mealLogIds.push(log.id);
    if (!mealGroup.primaryMealLogId) {
      mealGroup.primaryMealLogId = log.id;
    }
    mealGroup.isHomeCooked = Boolean(log.is_home_cooked);

    const rawItems = Array.isArray(log.meal_log_items) ? log.meal_log_items : [];
    for (const item of rawItems) {
      const normalized: DiaryItemView = {
        id: item.id,
        meal_log_id: item.meal_log_id,
        food_id: item.food_id,
        name: item.name,
        quantity: Number(item.quantity),
        unit: item.unit,
        grams: Number(item.grams),
        kcal: Number(item.kcal),
        protein_g: Number(item.protein_g),
        carbs_g: Number(item.carbs_g),
        fat_g: Number(item.fat_g),
        fiber_g: Number(item.fiber_g),
        source: item.source,
        match_confidence:
          item.match_confidence !== null ? Number(item.match_confidence) : null,
      };
      mealGroup.items.push(normalized);
      mealGroup.totals.kcal = round1(mealGroup.totals.kcal + normalized.kcal);
      mealGroup.totals.protein_g = round1(
        mealGroup.totals.protein_g + normalized.protein_g,
      );
      mealGroup.totals.carbs_g = round1(mealGroup.totals.carbs_g + normalized.carbs_g);
      mealGroup.totals.fat_g = round1(mealGroup.totals.fat_g + normalized.fat_g);
      mealGroup.totals.fiber_g = round1(mealGroup.totals.fiber_g + normalized.fiber_g);
    }
  }

  for (const mealKey of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
    const t = result.meals[mealKey].totals;
    result.totals.kcal = round1(result.totals.kcal + t.kcal);
    result.totals.protein_g = round1(result.totals.protein_g + t.protein_g);
    result.totals.carbs_g = round1(result.totals.carbs_g + t.carbs_g);
    result.totals.fat_g = round1(result.totals.fat_g + t.fat_g);
    result.totals.fiber_g = round1(result.totals.fiber_g + t.fiber_g);
  }

  // Count meals with at least 1 logged item in the current week
  const mealBuckets = new Map<string, boolean>();
  for (const row of weekLogsRes.data ?? []) {
    const items = Array.isArray(row.meal_log_items) ? row.meal_log_items : [];
    if (items.length === 0) continue;
    const key = `${row.log_date}:${row.meal}`;
    const existing = mealBuckets.get(key);
    if (existing === undefined) {
      mealBuckets.set(key, Boolean(row.is_home_cooked));
    } else {
      mealBuckets.set(key, existing && Boolean(row.is_home_cooked));
    }
  }

  let homeMeals = 0;
  for (const isHome of mealBuckets.values()) {
    if (isHome) homeMeals++;
  }
  result.weeklyHomeCooked = {
    homeMeals,
    totalMeals: mealBuckets.size,
  };

  return result;
}

export async function getWaterDayServer(
  userId: string,
  logDate: string,
  waterTargetMl: number,
): Promise<WaterDayData> {
  const supabase = await createClient();
  const weekDates = getWeekDates(logDate);
  const weekStart = weekDates[0] ?? logDate;
  const weekEnd = weekDates[6] ?? logDate;
  const streakWindowStart = shiftIsoDate(logDate, -30);
  const queryStart = streakWindowStart < weekStart ? streakWindowStart : weekStart;

  const { data } = await supabase
    .from('water_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('log_date', queryStart)
    .lte('log_date', weekEnd)
    .order('created_at', { ascending: false });

  const allLogs = data ?? [];
  const todayLogs = allLogs.filter((l) => l.log_date === logDate);
  const totalsByDate = new Map<string, number>();

  for (const l of allLogs) {
    totalsByDate.set(l.log_date, (totalsByDate.get(l.log_date) ?? 0) + l.amount_ml);
  }

  const weeklyTotals = weekDates.map((d) => ({
    date: d,
    totalMl: totalsByDate.get(d) ?? 0,
  }));

  let streakDays = 0;
  let cursor = logDate;
  const todayTotal = totalsByDate.get(logDate) ?? 0;
  if (todayTotal < waterTargetMl) {
    // Allow streak to continue from yesterday if today is still in progress
    cursor = shiftIsoDate(logDate, -1);
  }

  for (let i = 0; i < 31; i++) {
    const total = totalsByDate.get(cursor) ?? 0;
    if (total >= waterTargetMl) {
      streakDays++;
      cursor = shiftIsoDate(cursor, -1);
    } else {
      break;
    }
  }

  return {
    logDate,
    totalMl: todayTotal,
    logs: todayLogs,
    weeklyTotals,
    streakDays,
  };
}

export async function getWeightSummaryServer(
  userId: string,
  todayIso: string,
): Promise<WeightSummaryData> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('weight_logs')
    .select('*')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .limit(30);

  const history = (data ?? []).map((row) => ({
    ...row,
    weight_kg: Number(row.weight_kg),
  }));

  const latest = history[0] ?? null;
  const sevenDaysAgo = shiftIsoDate(todayIso, -7);
  const previousWeek =
    history.find((entry) => entry.log_date <= sevenDaysAgo) ??
    (history.length > 1 ? (history[history.length - 1] ?? null) : null);

  return {
    latest,
    previousWeek,
    history: [...history].reverse(),
  };
}

export function resolveTodayFromTimezone(timezone: string | null | undefined): string {
  return getUserLocalDate(timezone);
}
