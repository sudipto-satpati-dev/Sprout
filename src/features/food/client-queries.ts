'use client';

import {
  createCustomFoodSchema,
  foodReportSchema,
  foodSearchQuerySchema,
  updateOwnedFoodSchema,
  type CreateCustomFoodValues,
  type FoodReportValues,
  type UpdateOwnedFoodValues,
} from '@/features/food/schemas';
import { toFoodSummary, type FoodSummary } from '@/features/food/summary';
import { computePer100gFromServing, parseAliasInput } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import type { Food, FoodAlias, FoodUnit } from '@/types';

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

function buildNormalizedFoodFields(parsed: UpdateOwnedFoodValues) {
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

  return {
    isWeightOrVolume,
    totalServingGrams: Math.round(totalServingGrams * 100) / 100,
    per100,
    isLiquid,
    defaultServingLabel,
  };
}

export async function createCustomFoodClient(
  userId: string,
  values: CreateCustomFoodValues,
): Promise<Food> {
  const parsed = createCustomFoodSchema.parse(values);
  const { isWeightOrVolume, totalServingGrams, per100, isLiquid, defaultServingLabel } =
    buildNormalizedFoodFields(parsed);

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
      default_serving_g: totalServingGrams,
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
    await submitFoodForApprovalClient(userId, created.id);
  }

  return created;
}

export interface OwnedFoodDetails {
  food: Food;
  units: FoodUnit[];
  aliases: FoodAlias[];
  submittedForApproval: boolean;
}

export async function getOwnedFoodDetailsClient(
  userId: string,
  foodId: string,
): Promise<OwnedFoodDetails> {
  const supabase = createClient();
  const [foodRes, unitsRes, aliasesRes, reportRes] = await Promise.all([
    supabase.from('foods').select('*').eq('id', foodId).is('merged_into', null).single(),
    supabase
      .from('food_units')
      .select('*')
      .eq('food_id', foodId)
      .order('grams', { ascending: true }),
    supabase
      .from('food_aliases')
      .select('*')
      .eq('food_id', foodId)
      .order('alias', { ascending: true }),
    supabase
      .from('food_reports')
      .select('id')
      .eq('food_id', foodId)
      .eq('user_id', userId)
      .eq('reason', 'community_submission')
      .eq('status', 'open')
      .maybeSingle(),
  ]);

  if (foodRes.error || !foodRes.data) {
    throw new Error(foodRes.error?.message ?? 'Could not load food details.');
  }

  return {
    food: foodRes.data,
    units: unitsRes.data ?? [],
    aliases: aliasesRes.data ?? [],
    submittedForApproval: Boolean(reportRes.data),
  };
}

export async function updateOwnedFoodClient(
  userId: string,
  foodId: string,
  values: UpdateOwnedFoodValues,
): Promise<OwnedFoodDetails> {
  const parsed = updateOwnedFoodSchema.parse(values);
  const { isWeightOrVolume, totalServingGrams, per100, isLiquid, defaultServingLabel } =
    buildNormalizedFoodFields(parsed);

  const supabase = createClient();
  const { data: updated, error } = await supabase
    .from('foods')
    .update({
      name: parsed.name,
      brand: parsed.brand || null,
      cuisine: parsed.cuisine || null,
      kcal_100: per100.kcal_100,
      protein_100: per100.protein_100,
      carbs_100: per100.carbs_100,
      fat_100: per100.fat_100,
      fiber_100: per100.fiber_100,
      is_liquid: isLiquid,
      default_serving_g: totalServingGrams,
      default_serving_label: defaultServingLabel,
    })
    .eq('id', foodId)
    .eq('created_by', userId)
    .eq('verified', false)
    .select('*')
    .single();

  if (error || !updated) {
    throw new Error(error?.message ?? 'Could not save food changes.');
  }

  if (!isWeightOrVolume) {
    const { error: unitErr } = await supabase.from('food_units').upsert(
      {
        food_id: updated.id,
        unit: parsed.servingUnit,
        grams: Math.round(parsed.gramsPerUnit * 100) / 100,
      },
      { onConflict: 'food_id,unit' },
    );
    if (unitErr) {
      throw new Error(unitErr.message);
    }
  }

  const desiredAliases = parseAliasInput(parsed.aliasesRaw);
  const { error: deleteAliasErr } = await supabase
    .from('food_aliases')
    .delete()
    .eq('food_id', updated.id);
  if (deleteAliasErr) {
    throw new Error(deleteAliasErr.message);
  }

  if (desiredAliases.length > 0) {
    const { error: insertAliasErr } = await supabase.from('food_aliases').upsert(
      desiredAliases.map((alias) => ({ food_id: updated.id, alias })),
      { onConflict: 'food_id,alias_norm', ignoreDuplicates: true },
    );
    if (insertAliasErr) {
      throw new Error(insertAliasErr.message);
    }
  }

  return getOwnedFoodDetailsClient(userId, updated.id);
}

export async function submitFoodForApprovalClient(
  userId: string,
  foodId: string,
): Promise<void> {
  const supabase = createClient();
  const { data: existing } = await supabase
    .from('food_reports')
    .select('id')
    .eq('food_id', foodId)
    .eq('user_id', userId)
    .eq('reason', 'community_submission')
    .eq('status', 'open')
    .maybeSingle();

  if (existing) return;

  const { error } = await supabase.from('food_reports').insert({
    food_id: foodId,
    user_id: userId,
    reason: 'community_submission',
    suggested: { requested_share: true },
  });

  if (error) {
    throw new Error(error.message);
  }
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
