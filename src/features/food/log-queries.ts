'use client';

import {
  saveMealLogSchema,
  updateMealLogItemSchema,
  waterLogSchema,
  weightLogSchema,
  type SaveMealLogInput,
  type UpdateMealLogItemInput,
  type WaterLogInput,
  type WeightLogInput,
} from '@/features/food/log-schemas';
import {
  createEmptyDiaryDay,
  type DiaryDayData,
  type DiaryItemView,
  type WaterDayData,
  type WeightSummaryData,
} from '@/features/food/log-types';
import { toFoodSummary } from '@/features/food/summary';
import { getWeekDates, round1, shiftIsoDate } from '@/lib/nutrition';
import {
  enqueueMutation,
  readOfflineCachedFoods,
  writeOfflineCachedFoods,
} from '@/lib/offline/queue';
import { isLikelyNetworkError } from '@/lib/offline/sync';
import type { CachedOfflineFood } from '@/lib/offline/types';
import { createClient } from '@/lib/supabase/client';
import { generateUuid } from '@/lib/utils/uuid';
import type { MealEnum, WaterLog, WeightLog } from '@/types';

// =====================================================================
// Snapshot Helpers for Seamless Offline Navigation
// =====================================================================

function readJsonStorage<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDiarySnapshotKey(userId: string, logDate: string): string {
  return `sprout_diary_v1_${userId}_${logDate}`;
}

export function getWaterSnapshotKey(userId: string, logDate: string): string {
  return `sprout_water_v1_${userId}_${logDate}`;
}

export function getWeightSnapshotKey(userId: string): string {
  return `sprout_weight_v1_${userId}`;
}

export function recomputeDiaryTotals(data: DiaryDayData): DiaryDayData {
  const next: DiaryDayData = {
    ...data,
    meals: {
      breakfast: { ...data.meals.breakfast },
      lunch: { ...data.meals.lunch },
      dinner: { ...data.meals.dinner },
      snack: { ...data.meals.snack },
    },
    totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
  };

  for (const mealKey of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
    const m = next.meals[mealKey];
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    let fiber = 0;
    for (const item of m.items) {
      kcal += item.kcal;
      protein += item.protein_g;
      carbs += item.carbs_g;
      fat += item.fat_g;
      fiber += item.fiber_g;
    }
    m.totals = {
      kcal: round1(kcal),
      protein_g: round1(protein),
      carbs_g: round1(carbs),
      fat_g: round1(fat),
      fiber_g: round1(fiber),
    };
    next.totals.kcal = round1(next.totals.kcal + m.totals.kcal);
    next.totals.protein_g = round1(next.totals.protein_g + m.totals.protein_g);
    next.totals.carbs_g = round1(next.totals.carbs_g + m.totals.carbs_g);
    next.totals.fat_g = round1(next.totals.fat_g + m.totals.fat_g);
    next.totals.fiber_g = round1(next.totals.fiber_g + m.totals.fiber_g);
  }

  return next;
}

// =====================================================================
// Read Queries (with Offline Cache Fallback)
// =====================================================================

export async function getDiaryDayClient(
  userId: string,
  logDate: string,
): Promise<DiaryDayData> {
  const cacheKey = getDiarySnapshotKey(userId, logDate);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return readJsonStorage<DiaryDayData>(cacheKey) ?? createEmptyDiaryDay(logDate);
  }

  const supabase = createClient();
  const weekDates = getWeekDates(logDate);
  const weekStart = weekDates[0] ?? logDate;
  const weekEnd = weekDates[6] ?? logDate;

  try {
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

    if (dayLogsRes.error) throw new Error(dayLogsRes.error.message);
    if (weekLogsRes.error) throw new Error(weekLogsRes.error.message);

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
        mealGroup.items.push({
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
        });
      }
    }

    const mealBuckets = new Map<string, boolean>();
    for (const row of weekLogsRes.data ?? []) {
      const items = Array.isArray(row.meal_log_items) ? row.meal_log_items : [];
      if (items.length === 0) continue;
      const key = `${row.log_date}:${row.meal}`;
      const existing = mealBuckets.get(key);
      mealBuckets.set(
        key,
        existing === undefined
          ? Boolean(row.is_home_cooked)
          : existing && Boolean(row.is_home_cooked),
      );
    }

    let homeMeals = 0;
    for (const isHome of mealBuckets.values()) {
      if (isHome) homeMeals++;
    }
    result.weeklyHomeCooked = { homeMeals, totalMeals: mealBuckets.size };

    const finalized = recomputeDiaryTotals(result);
    writeJsonStorage(cacheKey, finalized);
    return finalized;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readJsonStorage<DiaryDayData>(cacheKey) ?? createEmptyDiaryDay(logDate);
    }
    throw err;
  }
}

export async function getWaterDayClient(
  userId: string,
  logDate: string,
  waterTargetMl: number,
): Promise<WaterDayData> {
  const cacheKey = getWaterSnapshotKey(userId, logDate);
  const emptyWeek = getWeekDates(logDate).map((date) => ({ date, totalMl: 0 }));

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (
      readJsonStorage<WaterDayData>(cacheKey) ?? {
        logDate,
        totalMl: 0,
        logs: [],
        weeklyTotals: emptyWeek,
        streakDays: 0,
      }
    );
  }

  const supabase = createClient();
  const weekDates = getWeekDates(logDate);
  const weekStart = weekDates[0] ?? logDate;
  const weekEnd = weekDates[6] ?? logDate;
  const streakWindowStart = shiftIsoDate(logDate, -30);
  const queryStart = streakWindowStart < weekStart ? streakWindowStart : weekStart;

  try {
    const { data, error } = await supabase
      .from('water_logs')
      .select('*')
      .eq('user_id', userId)
      .gte('log_date', queryStart)
      .lte('log_date', weekEnd)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    const allLogs = data ?? [];
    const todayLogs = allLogs.filter((l) => l.log_date === logDate);
    const totalsByDate = new Map<string, number>();

    for (const l of allLogs) {
      totalsByDate.set(l.log_date, (totalsByDate.get(l.log_date) ?? 0) + l.amount_ml);
    }

    const weeklyTotals = weekDates.map((date) => ({
      date,
      totalMl: totalsByDate.get(date) ?? 0,
    }));

    const todayTotal = totalsByDate.get(logDate) ?? 0;
    let streakDays = 0;
    let cursor = todayTotal >= waterTargetMl ? logDate : shiftIsoDate(logDate, -1);

    for (let i = 0; i < 31; i++) {
      if ((totalsByDate.get(cursor) ?? 0) >= waterTargetMl) {
        streakDays++;
        cursor = shiftIsoDate(cursor, -1);
      } else {
        break;
      }
    }

    const res: WaterDayData = {
      logDate,
      totalMl: todayTotal,
      logs: todayLogs,
      weeklyTotals,
      streakDays,
    };
    writeJsonStorage(cacheKey, res);
    return res;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return (
        readJsonStorage<WaterDayData>(cacheKey) ?? {
          logDate,
          totalMl: 0,
          logs: [],
          weeklyTotals: emptyWeek,
          streakDays: 0,
        }
      );
    }
    throw err;
  }
}

export async function getWeightSummaryClient(
  userId: string,
  todayIso: string,
): Promise<WeightSummaryData> {
  const cacheKey = getWeightSnapshotKey(userId);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (
      readJsonStorage<WeightSummaryData>(cacheKey) ?? {
        latest: null,
        previousWeek: null,
        history: [],
      }
    );
  }

  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from('weight_logs')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .limit(30);

    if (error) throw new Error(error.message);

    const history = (data ?? []).map((row) => ({
      ...row,
      weight_kg: Number(row.weight_kg),
    }));
    const latest = history[0] ?? null;
    const sevenDaysAgo = shiftIsoDate(todayIso, -7);
    const previousWeek =
      history.find((entry) => entry.log_date <= sevenDaysAgo) ??
      (history.length > 1 ? (history[history.length - 1] ?? null) : null);

    const res: WeightSummaryData = {
      latest,
      previousWeek,
      history: [...history].reverse(),
    };
    writeJsonStorage(cacheKey, res);
    return res;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return (
        readJsonStorage<WeightSummaryData>(cacheKey) ?? {
          latest: null,
          previousWeek: null,
          history: [],
        }
      );
    }
    throw err;
  }
}

export async function getCachedFavoriteFoodsWithUnits(
  userId: string,
): Promise<CachedOfflineFood[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return readOfflineCachedFoods(userId, 'favorites');
  }

  const supabase = createClient();
  try {
    const { data, error } = await supabase
      .from('food_favorites')
      .select('food_id, created_at, foods (*, food_units (unit, grams))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    const items: CachedOfflineFood[] = [];
    for (const row of data ?? []) {
      const food = row.foods;
      if (food && food.merged_into === null) {
        const units = Array.isArray(food.food_units)
          ? food.food_units.map((u) => ({ unit: u.unit, grams: Number(u.grams) }))
          : [];
        items.push({
          ...toFoodSummary(food),
          units,
        });
      }
    }
    writeOfflineCachedFoods(userId, 'favorites', items);
    return items;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      return readOfflineCachedFoods(userId, 'favorites');
    }
    throw err;
  }
}

export async function fetchFoodUnitsForFood(
  foodId: string,
): Promise<{ unit: string; grams: number }[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return [];
  }
  try {
    const supabase = createClient();
    const { data } = await supabase
      .from('food_units')
      .select('unit, grams')
      .eq('food_id', foodId);
    return (data ?? []).map((u) => ({ unit: u.unit, grams: Number(u.grams) }));
  } catch {
    return [];
  }
}

// =====================================================================
// Offline-Aware Idempotent Mutations
// =====================================================================

export async function saveMealLogWithOffline(
  userId: string,
  input: SaveMealLogInput,
): Promise<{ queued: boolean }> {
  const parsed = saveMealLogSchema.parse(input);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error: logErr } = await supabase.from('meal_logs').upsert(
        {
          id: parsed.mealLogId,
          user_id: userId,
          log_date: parsed.logDate,
          meal: parsed.meal,
          is_home_cooked: parsed.isHomeCooked,
          ...(parsed.recipeId ? { recipe_id: parsed.recipeId } : {}),
        },
        { onConflict: 'id' },
      );
      if (logErr) throw new Error(logErr.message);

      const { error: itemsErr } = await supabase.from('meal_log_items').upsert(
        parsed.items.map((item) => ({
          id: item.id,
          meal_log_id: parsed.mealLogId,
          user_id: userId,
          food_id: item.food_id,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          grams: item.grams,
          kcal: item.kcal,
          protein_g: item.protein_g,
          carbs_g: item.carbs_g,
          fat_g: item.fat_g,
          fiber_g: item.fiber_g,
          source: item.source,
          match_confidence: item.match_confidence,
        })),
        { onConflict: 'id' },
      );
      if (itemsErr) throw new Error(itemsErr.message);
      return { queued: false };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'add_meal',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: {
      mealLogId: parsed.mealLogId,
      logDate: parsed.logDate,
      meal: parsed.meal,
      isHomeCooked: parsed.isHomeCooked,
      ...(parsed.recipeId ? { recipeId: parsed.recipeId } : {}),
      items: parsed.items,
    },
  });
  return { queued: true };
}

export async function updateMealLogItemWithOffline(
  userId: string,
  input: UpdateMealLogItemInput,
): Promise<{ queued: boolean }> {
  const parsed = updateMealLogItemSchema.parse(input);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('meal_log_items')
        .update({
          quantity: parsed.quantity,
          unit: parsed.unit,
          grams: parsed.grams,
          kcal: parsed.kcal,
          protein_g: parsed.protein_g,
          carbs_g: parsed.carbs_g,
          fat_g: parsed.fat_g,
          fiber_g: parsed.fiber_g,
        })
        .eq('id', parsed.itemId)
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
    kind: 'update_meal_item',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: parsed,
  });
  return { queued: true };
}

export async function deleteMealLogItemWithOffline(
  userId: string,
  itemId: string,
): Promise<{ queued: boolean }> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('meal_log_items')
        .delete()
        .eq('id', itemId)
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
    kind: 'delete_meal_item',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { itemId },
  });
  return { queued: true };
}

export async function toggleMealHomeCookedWithOffline(
  userId: string,
  logDate: string,
  meal: MealEnum,
  isHomeCooked: boolean,
): Promise<{ queued: boolean }> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('meal_logs')
        .update({ is_home_cooked: isHomeCooked })
        .eq('user_id', userId)
        .eq('log_date', logDate)
        .eq('meal', meal);
      if (error) throw new Error(error.message);
      return { queued: false };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'toggle_home_cooked',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { logDate, meal, isHomeCooked },
  });
  return { queued: true };
}

export async function addWaterLogWithOffline(
  userId: string,
  input: WaterLogInput,
): Promise<{ queued: boolean; log: WaterLog }> {
  const parsed = waterLogSchema.parse(input);
  const createdAt = new Date().toISOString();
  const log: WaterLog = {
    id: parsed.id,
    user_id: userId,
    log_date: parsed.logDate,
    amount_ml: parsed.amountMl,
    created_at: createdAt,
  };

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('water_logs').upsert(log, {
        onConflict: 'id',
      });
      if (error) throw new Error(error.message);
      return { queued: false, log };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'add_water',
    createdAt,
    retryCount: 0,
    payload: {
      id: parsed.id,
      logDate: parsed.logDate,
      amountMl: parsed.amountMl,
      createdAt,
    },
  });
  return { queued: true, log };
}

export async function deleteWaterLogWithOffline(
  userId: string,
  id: string,
): Promise<{ queued: boolean }> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('water_logs')
        .delete()
        .eq('id', id)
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
    kind: 'delete_water',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { id },
  });
  return { queued: true };
}

export async function upsertWeightLogWithOffline(
  userId: string,
  input: WeightLogInput,
): Promise<{ queued: boolean; log: WeightLog }> {
  const parsed = weightLogSchema.parse(input);
  const createdAt = new Date().toISOString();
  const log: WeightLog = {
    id: parsed.id,
    user_id: userId,
    log_date: parsed.logDate,
    weight_kg: parsed.weightKg,
    note: parsed.note,
    created_at: createdAt,
  };

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('weight_logs').upsert(
        {
          id: parsed.id,
          user_id: userId,
          log_date: parsed.logDate,
          weight_kg: parsed.weightKg,
          note: parsed.note,
        },
        { onConflict: 'user_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return { queued: false, log };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'upsert_weight',
    createdAt,
    retryCount: 0,
    payload: {
      id: parsed.id,
      logDate: parsed.logDate,
      weightKg: parsed.weightKg,
      note: parsed.note,
    },
  });
  return { queued: true, log };
}

export function applyOptimisticDiaryItems(
  prev: DiaryDayData | undefined,
  logDate: string,
  meal: MealEnum,
  mealLogId: string,
  isHomeCooked: boolean,
  newItems: DiaryItemView[],
): DiaryDayData {
  const base = prev ? { ...prev } : createEmptyDiaryDay(logDate);
  const group = base.meals[meal];
  const updatedGroup = {
    ...group,
    primaryMealLogId: group.primaryMealLogId ?? mealLogId,
    mealLogIds: group.mealLogIds.includes(mealLogId)
      ? group.mealLogIds
      : [...group.mealLogIds, mealLogId],
    isHomeCooked,
    items: [...group.items, ...newItems],
  };

  const next = recomputeDiaryTotals({
    ...base,
    meals: {
      ...base.meals,
      [meal]: updatedGroup,
    },
  });

  return next;
}

export function saveDiarySnapshot(
  userId: string,
  logDate: string,
  data: DiaryDayData,
): void {
  writeJsonStorage(getDiarySnapshotKey(userId, logDate), data);
}

export function saveWaterSnapshot(
  userId: string,
  logDate: string,
  data: WaterDayData,
): void {
  writeJsonStorage(getWaterSnapshotKey(userId, logDate), data);
}

export function saveWeightSnapshot(userId: string, data: WeightSummaryData): void {
  writeJsonStorage(getWeightSnapshotKey(userId), data);
}
