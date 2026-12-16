'use client';

import {
  buildCookOverviewData,
  getCookLookbackStart,
  normalizeShoppingItems,
} from '@/features/cook/normalizers';
import type {
  CookOverviewData,
  PantryItemView,
  RecipeView,
  ShoppingItemView,
} from '@/features/cook/types';
import { saveMealLogWithOffline } from '@/features/food/log-queries';
import type { RecipeSuggestRequest } from '@/lib/ai/schemas';
import type { RecipeSuggestEngineResponse } from '@/lib/ai/recipe-ai';
import { emitActivityEventClient } from '@/features/groups/activity';
import {
  computePantryDeductions,
  inferFoodCategory,
  round1,
  type CookingCategory,
  type RecipeIngredientEntry,
} from '@/lib/nutrition';
import { enqueueMutation } from '@/lib/offline/queue';
import { isLikelyNetworkError } from '@/lib/offline/sync';
import type { QueuedMutation } from '@/lib/offline/types';
import { createClient } from '@/lib/supabase/client';
import { generateUuid } from '@/lib/utils/uuid';
import type {
  DietEnum,
  MealEnum,
  PantryItem,
  Profile,
  Recipe,
  RecipeCook,
  ShoppingItem,
} from '@/types';
import type { Json } from '@/types/database';

const COOK_SNAPSHOT_PREFIX = 'sprout_cook_v1_';
const AI_RECIPES_CACHE_PREFIX = 'sprout_cook_ai_recipes_v1_';

function getCookSnapshotKey(userId: string): string {
  return `${COOK_SNAPSHOT_PREFIX}${userId}`;
}

function getAiRecipesKey(userId: string): string {
  return `${AI_RECIPES_CACHE_PREFIX}${userId}`;
}

export function saveCookSnapshot(userId: string, data: CookOverviewData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCookSnapshotKey(userId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function readCookSnapshot(userId: string): CookOverviewData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getCookSnapshotKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as CookOverviewData;
  } catch {
    return null;
  }
}

export function saveCachedAiRecipes(userId: string, recipes: RecipeView[]): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readCachedAiRecipes(userId);
    const byId = new Map<string, RecipeView>(existing.map((r) => [r.id, r]));
    for (const r of recipes) {
      byId.set(r.id, r);
    }
    const trimmed = Array.from(byId.values()).slice(-30);
    window.localStorage.setItem(getAiRecipesKey(userId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
}

export function readCachedAiRecipes(userId: string): RecipeView[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getAiRecipesKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecipeView[]) : [];
  } catch {
    return [];
  }
}

export function findCachedAiRecipeById(
  userId: string,
  recipeId: string,
): RecipeView | null {
  return readCachedAiRecipes(userId).find((r) => r.id === recipeId) ?? null;
}

export async function getCookOverviewClient(
  userId: string,
  todayIso: string,
): Promise<CookOverviewData> {
  const supabase = createClient();
  const lookbackStart = getCookLookbackStart(todayIso);

  try {
    const [
      profileRes,
      pantryRes,
      recipesRes,
      favoritesRes,
      shoppingRes,
      dailyNutritionRes,
      mealsRes,
      cooksRes,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select(
          'id, diet, allergies, cuisines, calorie_target, protein_target_g, eating_out_avg_cost',
        )
        .eq('id', userId)
        .single(),
      supabase
        .from('pantry_items')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false }),
      supabase
        .from('recipes')
        .select('*')
        .or(
          `user_id.eq.${userId},and(is_public.eq.true,verified.eq.true),user_id.is.null`,
        )
        .order('created_at', { ascending: false }),
      supabase.from('recipe_favorites').select('recipe_id').eq('user_id', userId),
      supabase
        .from('shopping_items')
        .select('*')
        .eq('user_id', userId)
        .order('is_checked', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('daily_nutrition')
        .select('kcal, protein_g')
        .eq('user_id', userId)
        .eq('log_date', todayIso)
        .maybeSingle(),
      supabase
        .from('meal_logs')
        .select('log_date, is_home_cooked')
        .eq('user_id', userId)
        .gte('log_date', lookbackStart),
      supabase
        .from('recipe_cooks')
        .select('cooked_on')
        .eq('user_id', userId)
        .gte('cooked_on', lookbackStart),
    ]);

    if (profileRes.error || !profileRes.data) {
      throw new Error(profileRes.error?.message ?? 'Unable to load cook profile');
    }

    const overview = buildCookOverviewData({
      profile: profileRes.data as Pick<
        Profile,
        | 'id'
        | 'diet'
        | 'allergies'
        | 'cuisines'
        | 'calorie_target'
        | 'protein_target_g'
        | 'eating_out_avg_cost'
      >,
      todayIso,
      eatenTodayKcal: Number(dailyNutritionRes.data?.kcal ?? 0),
      eatenTodayProteinG: Number(dailyNutritionRes.data?.protein_g ?? 0),
      pantryRows: (pantryRes.data ?? []) as PantryItem[],
      recipeRows: (recipesRes.data ?? []) as Recipe[],
      favoriteIds: (favoritesRes.data ?? []).map((f) => f.recipe_id),
      shoppingRows: (shoppingRes.data ?? []) as ShoppingItem[],
      recentMeals: (mealsRes.data ?? []).map((m) => ({
        log_date: m.log_date,
        is_home_cooked: Boolean(m.is_home_cooked),
      })),
      recentCooks: (cooksRes.data ?? []) as Pick<RecipeCook, 'cooked_on'>[],
    });

    saveCookSnapshot(userId, overview);
    return overview;
  } catch (err) {
    const snapshot = readCookSnapshot(userId);
    if (snapshot) return snapshot;
    throw err;
  }
}

export async function getShoppingListClient(userId: string): Promise<ShoppingItemView[]> {
  const supabase = createClient();
  try {
    const [shoppingRes, recipesRes] = await Promise.all([
      supabase
        .from('shopping_items')
        .select('*')
        .eq('user_id', userId)
        .order('is_checked', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('recipes')
        .select('id, title')
        .or(`user_id.eq.${userId},is_public.eq.true,user_id.is.null`),
    ]);

    if (shoppingRes.error) {
      throw new Error(shoppingRes.error.message);
    }

    const titleMap = new Map<string, string>(
      (recipesRes.data ?? []).map((r) => [r.id, r.title]),
    );
    return normalizeShoppingItems((shoppingRes.data ?? []) as ShoppingItem[], titleMap);
  } catch (err) {
    const snapshot = readCookSnapshot(userId);
    if (snapshot) return snapshot.shoppingItems;
    throw err;
  }
}

export async function requestRecipeSuggestions(
  request: RecipeSuggestRequest,
): Promise<RecipeSuggestEngineResponse> {
  const response = await fetch('/api/ai/recipes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const body = (await response.json()) as
    RecipeSuggestEngineResponse | { error?: { message?: string } };

  if (!response.ok) {
    const msg =
      'error' in body && body.error?.message
        ? body.error.message
        : 'Unable to fetch recipe suggestions.';
    throw new Error(msg);
  }

  return body as RecipeSuggestEngineResponse;
}

export async function upsertPantryItemWithOffline(
  userId: string,
  input: {
    id?: string;
    food_id: string | null;
    name: string;
    quantity: number | null;
    unit: string;
    grams: number | null;
    category?: CookingCategory;
    expires_on: string | null;
    is_staple: boolean;
  },
): Promise<{ itemId: string; queued: boolean }> {
  const itemId = input.id ?? generateUuid();
  const updatedAt = new Date().toISOString();
  const category = input.category ?? inferFoodCategory(input.name);

  const mutation: QueuedMutation = {
    id: generateUuid(),
    userId,
    kind: 'upsert_pantry_item',
    createdAt: updatedAt,
    retryCount: 0,
    payload: {
      itemId,
      food_id: input.food_id,
      name: input.name.trim(),
      quantity: input.quantity,
      unit: input.unit.trim() || 'g',
      grams: input.grams,
      category,
      expires_on: input.expires_on,
      is_staple: input.is_staple,
      updated_at: updatedAt,
    },
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await enqueueMutation(mutation);
    return { itemId, queued: true };
  }

  const supabase = createClient();
  const { error } = await supabase.from('pantry_items').upsert(
    {
      id: itemId,
      user_id: userId,
      food_id: input.food_id,
      name: input.name.trim(),
      quantity: input.quantity,
      unit: input.unit.trim() || 'g',
      grams: input.grams,
      category,
      expires_on: input.expires_on,
      is_staple: input.is_staple,
      updated_at: updatedAt,
    },
    { onConflict: 'id' },
  );

  if (error) {
    if (isLikelyNetworkError(error)) {
      await enqueueMutation(mutation);
      return { itemId, queued: true };
    }
    throw new Error(error.message);
  }

  return { itemId, queued: false };
}

export async function deletePantryItemWithOffline(
  userId: string,
  itemId: string,
): Promise<{ queued: boolean }> {
  const mutation: QueuedMutation = {
    id: generateUuid(),
    userId,
    kind: 'delete_pantry_item',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { itemId },
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await enqueueMutation(mutation);
    return { queued: true };
  }

  const supabase = createClient();
  const { error } = await supabase
    .from('pantry_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) {
    if (isLikelyNetworkError(error)) {
      await enqueueMutation(mutation);
      return { queued: true };
    }
    throw new Error(error.message);
  }

  return { queued: false };
}

export async function addPantryItemsFromQuickText(
  userId: string,
  text: string,
): Promise<{ addedCount: number; queued: boolean }> {
  const res = await fetch('/api/food/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  if (!res.ok) {
    throw new Error('Could not parse pantry ingredients.');
  }

  const resolved = (await res.json()) as {
    items: {
      input: string;
      food_id: string | null;
      name: string;
      quantity: number;
      unit: string;
      grams: number;
      unmatched: boolean;
    }[];
  };

  if (!resolved.items || resolved.items.length === 0) {
    throw new Error('No ingredients recognized. Try e.g. "2 onions, 500g chicken".');
  }

  let anyQueued = false;
  for (const item of resolved.items) {
    const cleanName = item.unmatched ? item.input.trim() : item.name;
    const result = await upsertPantryItemWithOffline(userId, {
      food_id: item.food_id,
      name: cleanName,
      quantity: item.quantity,
      unit: item.unit,
      grams: item.grams > 0 ? item.grams : null,
      category: inferFoodCategory(cleanName),
      expires_on: null,
      is_staple: false,
    });
    if (result.queued) anyQueued = true;
  }

  return { addedCount: resolved.items.length, queued: anyQueued };
}

export async function ensureRecipeSavedInDb(
  userId: string,
  recipe: RecipeView,
): Promise<string> {
  const supabase = createClient();
  const { data: existing } = await supabase
    .from('recipes')
    .select('id')
    .eq('id', recipe.id)
    .maybeSingle();

  if (existing?.id) {
    return existing.id;
  }

  const { error } = await supabase.from('recipes').insert({
    id: recipe.id,
    user_id: userId,
    title: recipe.title,
    description: recipe.description,
    cuisine: recipe.cuisine,
    diet: recipe.diet as DietEnum | null,
    servings: recipe.servings,
    prep_min: recipe.prep_min,
    cook_min: recipe.cook_min,
    difficulty: recipe.difficulty,
    ingredients: recipe.ingredients as unknown as NonNullable<Json>,
    steps: recipe.steps as unknown as NonNullable<Json>,
    tags: recipe.tags,
    kcal_per_serving: recipe.kcal_per_serving,
    protein_per_serving: recipe.protein_per_serving,
    carbs_per_serving: recipe.carbs_per_serving,
    fat_per_serving: recipe.fat_per_serving,
    source: recipe.source === 'curated' ? 'ai' : recipe.source,
    is_public: false,
    verified: false,
    review_status: recipe.source === 'ai' ? 'pending_review' : recipe.review_status,
  });

  if (error) {
    throw new Error(error.message);
  }

  return recipe.id;
}

export async function submitRecipeForLibraryReview(
  userId: string,
  recipeId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('recipes')
    .update({ review_status: 'pending_review' })
    .eq('id', recipeId)
    .eq('user_id', userId)
    .eq('verified', false);
  if (error) {
    throw new Error(error.message);
  }
}

export async function toggleRecipeFavorite(
  userId: string,
  recipe: RecipeView,
  nextFavorite: boolean,
): Promise<void> {
  const supabase = createClient();
  if (nextFavorite) {
    const recipeId = await ensureRecipeSavedInDb(userId, recipe);
    const { error } = await supabase
      .from('recipe_favorites')
      .upsert(
        { user_id: userId, recipe_id: recipeId },
        { onConflict: 'user_id,recipe_id' },
      );
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from('recipe_favorites')
      .delete()
      .eq('user_id', userId)
      .eq('recipe_id', recipe.id);
    if (error) throw new Error(error.message);
  }
}

export async function createCustomRecipe(
  userId: string,
  input: {
    title: string;
    description: string | null;
    cuisine: string | null;
    servings: number;
    prep_min: number;
    cook_min: number;
    difficulty: 'easy' | 'medium' | 'hard';
    ingredientsText: string;
    stepsText: string;
  },
): Promise<string> {
  const res = await fetch('/api/food/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: input.ingredientsText }),
  });

  let ingredients: RecipeIngredientEntry[] = [];
  let totalKcal = 0;
  let totalProtein = 0;
  let totalCarbs = 0;
  let totalFat = 0;

  if (res.ok) {
    const resolved = (await res.json()) as {
      items: {
        input: string;
        food_id: string | null;
        name: string;
        quantity: number;
        unit: string;
        grams: number;
        kcal: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
        unmatched: boolean;
      }[];
      totals: { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
    };
    ingredients = resolved.items.map((item) => ({
      name: item.unmatched ? item.input : item.name,
      food_id: item.food_id,
      quantity: item.quantity,
      unit: item.unit,
      grams: Math.max(1, item.grams),
      optional: false,
    }));
    totalKcal = resolved.totals.kcal;
    totalProtein = resolved.totals.protein_g;
    totalCarbs = resolved.totals.carbs_g;
    totalFat = resolved.totals.fat_g;
  } else {
    ingredients = input.ingredientsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({
        name,
        food_id: null,
        quantity: 1,
        unit: 'serving',
        grams: 100,
        optional: false,
      }));
  }

  const steps = input.stepsText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text, idx) => ({ n: idx + 1, text, timer_seconds: null }));

  const servings = Math.max(1, input.servings);
  const id = generateUuid();
  const supabase = createClient();
  const { error } = await supabase.from('recipes').insert({
    id,
    user_id: userId,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    cuisine: input.cuisine?.trim() || null,
    servings,
    prep_min: input.prep_min,
    cook_min: input.cook_min,
    difficulty: input.difficulty,
    ingredients: ingredients as unknown as NonNullable<Json>,
    steps: steps as unknown as NonNullable<Json>,
    tags: [],
    kcal_per_serving: round1(totalKcal / servings),
    protein_per_serving: round1(totalProtein / servings),
    carbs_per_serving: round1(totalCarbs / servings),
    fat_per_serving: round1(totalFat / servings),
    source: 'user',
    is_public: false,
  });

  if (error) throw new Error(error.message);
  return id;
}

export async function addShoppingItemsWithOffline(
  userId: string,
  items: {
    name: string;
    quantity: number | null;
    unit: string | null;
    category?: CookingCategory;
    recipe_id: string | null;
  }[],
): Promise<{ queued: boolean }> {
  let anyQueued = false;
  for (const item of items) {
    const itemId = generateUuid();
    const category = item.category ?? inferFoodCategory(item.name);
    const mutation: QueuedMutation = {
      id: generateUuid(),
      userId,
      kind: 'upsert_shopping_item',
      createdAt: new Date().toISOString(),
      retryCount: 0,
      payload: {
        itemId,
        name: item.name.trim(),
        quantity: item.quantity,
        unit: item.unit,
        category,
        recipe_id: item.recipe_id,
        is_checked: false,
      },
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await enqueueMutation(mutation);
      anyQueued = true;
      continue;
    }

    const supabase = createClient();
    const { error } = await supabase.from('shopping_items').insert({
      id: itemId,
      user_id: userId,
      name: item.name.trim(),
      quantity: item.quantity,
      unit: item.unit,
      category,
      recipe_id: item.recipe_id,
      is_checked: false,
    });
    if (error) {
      if (isLikelyNetworkError(error)) {
        await enqueueMutation(mutation);
        anyQueued = true;
      } else {
        throw new Error(error.message);
      }
    }
  }
  return { queued: anyQueued };
}

export async function updateShoppingItemWithOffline(
  userId: string,
  input: {
    id: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    category: CookingCategory;
    recipe_id: string | null;
    is_checked: boolean;
  },
): Promise<{ queued: boolean }> {
  const cleanName = input.name.trim();
  const cleanUnit = input.unit?.trim() ? input.unit.trim() : null;
  const mutation: QueuedMutation = {
    id: generateUuid(),
    userId,
    kind: 'upsert_shopping_item',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: {
      itemId: input.id,
      name: cleanName,
      quantity: input.quantity,
      unit: cleanUnit,
      category: input.category,
      recipe_id: input.recipe_id,
      is_checked: input.is_checked,
    },
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await enqueueMutation(mutation);
    return { queued: true };
  }

  const supabase = createClient();
  const { error } = await supabase
    .from('shopping_items')
    .update({
      name: cleanName,
      quantity: input.quantity,
      unit: cleanUnit,
      category: input.category,
    })
    .eq('id', input.id)
    .eq('user_id', userId);

  if (error) {
    if (isLikelyNetworkError(error)) {
      await enqueueMutation(mutation);
      return { queued: true };
    }
    throw new Error(error.message);
  }
  return { queued: false };
}

export async function toggleShoppingItemWithOffline(
  userId: string,
  itemId: string,
  isChecked: boolean,
): Promise<{ queued: boolean }> {
  const mutation: QueuedMutation = {
    id: generateUuid(),
    userId,
    kind: 'toggle_shopping_item',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { itemId, is_checked: isChecked },
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await enqueueMutation(mutation);
    return { queued: true };
  }

  const supabase = createClient();
  const { error } = await supabase
    .from('shopping_items')
    .update({ is_checked: isChecked })
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) {
    if (isLikelyNetworkError(error)) {
      await enqueueMutation(mutation);
      return { queued: true };
    }
    throw new Error(error.message);
  }
  return { queued: false };
}

export async function deleteShoppingItemWithOffline(
  userId: string,
  itemId: string,
): Promise<{ queued: boolean }> {
  const mutation: QueuedMutation = {
    id: generateUuid(),
    userId,
    kind: 'delete_shopping_item',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { itemId },
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await enqueueMutation(mutation);
    return { queued: true };
  }

  const supabase = createClient();
  const { error } = await supabase
    .from('shopping_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) {
    if (isLikelyNetworkError(error)) {
      await enqueueMutation(mutation);
      return { queued: true };
    }
    throw new Error(error.message);
  }
  return { queued: false };
}

export async function moveCheckedShoppingToPantry(
  userId: string,
  checkedItems: readonly ShoppingItemView[],
): Promise<void> {
  for (const item of checkedItems) {
    await upsertPantryItemWithOffline(userId, {
      food_id: null,
      name: item.name,
      quantity: item.quantity ?? 1,
      unit: item.unit ?? 'serving',
      grams:
        item.unit?.toLowerCase() === 'g' || item.unit?.toLowerCase() === 'ml'
          ? (item.quantity ?? 100)
          : null,
      category: item.category,
      expires_on: null,
      is_staple: false,
    });
    await deleteShoppingItemWithOffline(userId, item.id);
  }
}

export async function logRecipeAsMealAndDeductPantry(params: {
  userId: string;
  recipe: RecipeView;
  meal: MealEnum;
  logDate: string;
  servings: number;
  deductPantry: boolean;
  pantryItems: readonly PantryItemView[];
  rating: number | null;
}): Promise<{ queued: boolean; deductedCount: number }> {
  const { userId, recipe, meal, logDate, servings, deductPantry, pantryItems, rating } =
    params;

  let persistedRecipeId: string | null = recipe.id;
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      persistedRecipeId = await ensureRecipeSavedInDb(userId, recipe);
    } catch {
      persistedRecipeId = null;
    }
  }

  const scaledGrams = round1(
    recipe.ingredients.reduce((acc, ing) => acc + Math.max(0, ing.grams), 0) *
      (servings / Math.max(1, recipe.servings)),
  );

  const mealResult = await saveMealLogWithOffline(userId, {
    mealLogId: generateUuid(),
    logDate,
    meal,
    isHomeCooked: true,
    recipeId: persistedRecipeId,
    items: [
      {
        id: generateUuid(),
        food_id: null,
        name: recipe.title,
        quantity: servings,
        unit: servings === 1 ? 'serving' : 'servings',
        grams: Math.max(1, scaledGrams || 250 * servings),
        kcal: round1(recipe.kcal_per_serving * servings),
        protein_g: round1(recipe.protein_per_serving * servings),
        carbs_g: round1(recipe.carbs_per_serving * servings),
        fat_g: round1(recipe.fat_per_serving * servings),
        fiber_g: 0,
        source: recipe.source === 'ai' ? 'ai' : 'db',
        match_confidence: 1,
      },
    ],
  });

  // Record recipe_cooks
  const cookId = generateUuid();
  const cookMutation: QueuedMutation = {
    id: generateUuid(),
    userId,
    kind: 'log_recipe_cook',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: {
      cookId,
      recipeId: persistedRecipeId,
      cookedOn: logDate,
      servings,
      rating,
    },
  };

  let anyQueued = mealResult.queued;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await enqueueMutation(cookMutation);
    anyQueued = true;
  } else {
    const supabase = createClient();
    const { error } = await supabase.from('recipe_cooks').upsert(
      {
        id: cookId,
        user_id: userId,
        recipe_id: persistedRecipeId,
        cooked_on: logDate,
        servings,
        rating,
      },
      { onConflict: 'id' },
    );
    if (error && isLikelyNetworkError(error)) {
      await enqueueMutation(cookMutation);
      anyQueued = true;
    }
  }

  let deductedCount = 0;
  if (deductPantry) {
    const deductions = computePantryDeductions({
      ingredients: recipe.ingredients,
      recipeServings: recipe.servings,
      cookedServings: servings,
      pantryItems,
    });

    for (const d of deductions) {
      const orig = pantryItems.find((p) => p.id === d.pantryItemId);
      if (!orig) continue;
      const res = await upsertPantryItemWithOffline(userId, {
        id: orig.id,
        food_id: orig.food_id,
        name: orig.name,
        quantity: d.nextQuantity,
        unit: orig.unit,
        grams: d.nextGrams,
        category: orig.category,
        expires_on: orig.expires_on,
        is_staple: orig.is_staple,
      });
      if (res.queued) anyQueued = true;
      deductedCount += 1;
    }
  }

  if (!anyQueued) {
    void emitActivityEventClient(userId, {
      type: 'home_meal',
      visibilityKey: 'home_cooking',
      payload: { title: recipe.title, servings },
    });
  }

  return { queued: anyQueued, deductedCount };
}

export async function updateEatingOutAvgCost(
  userId: string,
  cost: number | null,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('profiles')
    .update({ eating_out_avg_cost: cost })
    .eq('id', userId);
  if (error) throw new Error(error.message);
}
