'use client';

import {
  createCustomFoodSchema,
  foodReportSchema,
  foodSearchQuerySchema,
  type CreateCustomFoodValues,
  type FoodReportValues,
} from '@/features/food/schemas';
import { toFoodSummary, type FoodSummary } from '@/features/food/summary';
import { computePer100gFromServing, parseAliasInput } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import type { Food } from '@/types';

export type { FoodSummary };

export async function searchFoodsClient(
  rawQuery: string,
  limit = 20,
): Promise<{ items: FoodSummary[]; durationMs: number }> {
  const parsed = foodSearchQuerySchema.parse({ q: rawQuery, limit });
  if (parsed.q.length < 2) {
    return { items: [], durationMs: 0 };
  }

  const supabase = createClient();
  const startedAt = performance.now();
  const { data, error } = await supabase.rpc('search_foods', {
    q: parsed.q,
    lim: parsed.limit,
  });
  const durationMs = Math.round(performance.now() - startedAt);

  if (error) {
    throw new Error(error.message);
  }

  const items = (data ?? []).map((row) =>
    toFoodSummary({
      ...row,
      brand: row.brand ?? null,
      cuisine: row.cuisine ?? null,
    }),
  );

  return { items, durationMs };
}

export async function getFavoriteFoodsClient(userId: string): Promise<FoodSummary[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('food_favorites')
    .select('food_id, created_at, foods (*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const items: FoodSummary[] = [];
  for (const row of data ?? []) {
    if (row.foods && row.foods.merged_into === null) {
      items.push(toFoodSummary(row.foods));
    }
  }
  return items;
}

export async function getMyFoodsClient(userId: string): Promise<FoodSummary[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('foods')
    .select('*')
    .eq('created_by', userId)
    .is('merged_into', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map(toFoodSummary);
}

export async function toggleFavoriteFoodClient(
  userId: string,
  foodId: string,
  nextFavorite: boolean,
): Promise<void> {
  const supabase = createClient();
  if (nextFavorite) {
    const { error } = await supabase
      .from('food_favorites')
      .upsert({ user_id: userId, food_id: foodId }, { onConflict: 'user_id,food_id' });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from('food_favorites')
      .delete()
      .eq('user_id', userId)
      .eq('food_id', foodId);
    if (error) throw new Error(error.message);
  }
}

export async function createCustomFoodClient(
  userId: string,
  values: CreateCustomFoodValues,
): Promise<Food> {
  const parsed = createCustomFoodSchema.parse(values);
  const isWeightOrVolume = parsed.servingUnit === 'g' || parsed.servingUnit === 'ml';
  const totalServingGrams = isWeightOrVolume
    ? parsed.servingAmount
    : parsed.servingAmount * parsed.gramsPerUnit;

  const per100 = computePer100gFromServing({
    servingGrams: totalServingGrams,
    kcal: parsed.kcal,
    proteinG: parsed.proteinG,
    carbsG: parsed.carbsG,
    fatG: parsed.fatG,
    fiberG: parsed.fiberG,
  });

  const isLiquid = parsed.servingUnit === 'ml';
  const defaultServingLabel = isWeightOrVolume
    ? `${parsed.servingAmount} ${parsed.servingUnit}`
    : `${parsed.servingAmount} ${parsed.servingUnit} (${Math.round(totalServingGrams)} g)`;

  const supabase = createClient();
  const { data: created, error } = await supabase
    .from('foods')
    .insert({
      name: parsed.name,
      brand: parsed.brand || null,
      cuisine: parsed.cuisine || 'Custom',
      kcal_100: per100.kcal_100,
      protein_100: per100.protein_100,
      carbs_100: per100.carbs_100,
      fat_100: per100.fat_100,
      fiber_100: per100.fiber_100,
      is_liquid: isLiquid,
      default_serving_g: Math.round(totalServingGrams * 100) / 100,
      default_serving_label: defaultServingLabel,
      source: 'user',
      verified: false,
      created_by: userId,
    })
    .select('*')
    .single();

  if (error || !created) {
    throw new Error(error?.message ?? 'Could not save custom food.');
  }

  // Persist household unit mapping when serving unit is a household unit (piece, bowl, cup, etc.)
  if (!isWeightOrVolume) {
    const { error: unitErr } = await supabase.from('food_units').upsert(
      {
        food_id: created.id,
        unit: parsed.servingUnit,
        grams: Math.round(parsed.gramsPerUnit * 100) / 100,
      },
      { onConflict: 'food_id,unit' },
    );
    if (unitErr) {
      throw new Error(unitErr.message);
    }
  }

  // Persist optional search aliases
  const aliases = parseAliasInput(parsed.aliasesRaw);
  if (aliases.length > 0) {
    const { error: aliasErr } = await supabase.from('food_aliases').upsert(
      aliases.map((alias) => ({ food_id: created.id, alias })),
      { onConflict: 'food_id,alias_norm', ignoreDuplicates: true },
    );
    if (aliasErr) {
      throw new Error(aliasErr.message);
    }
  }

  // Record community review submission when requested
  if (parsed.shareWithCommunity) {
    await supabase.from('food_reports').insert({
      food_id: created.id,
      user_id: userId,
      reason: 'community_submission',
      suggested: { requested_share: true },
    });
  }

  return created;
}

export async function deleteCustomFoodClient(
  userId: string,
  foodId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('foods')
    .delete()
    .eq('id', foodId)
    .eq('created_by', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function submitFoodReportClient(
  userId: string,
  values: FoodReportValues,
): Promise<void> {
  const parsed = foodReportSchema.parse(values);
  const supabase = createClient();
  const { error } = await supabase.from('food_reports').insert({
    food_id: parsed.foodId,
    user_id: userId,
    reason: parsed.reason,
  });

  if (error) {
    throw new Error(error.message);
  }
}

const RECENT_FOODS_LIMIT = 20;

function getRecentStorageKey(userId: string): string {
  return `sprout_recent_foods_v1_${userId}`;
}

export function readRecentFoods(userId: string): FoodSummary[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getRecentStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FoodSummary =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as FoodSummary).id === 'string' &&
        typeof (item as FoodSummary).name === 'string',
    );
  } catch {
    return [];
  }
}

export function recordRecentFood(userId: string, food: FoodSummary): FoodSummary[] {
  if (typeof window === 'undefined') return [];
  const existing = readRecentFoods(userId).filter((item) => item.id !== food.id);
  const next = [food, ...existing].slice(0, RECENT_FOODS_LIMIT);
  try {
    window.localStorage.setItem(getRecentStorageKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in restricted/private browsing contexts
  }
  return next;
}
