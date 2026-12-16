import 'server-only';

import {
  buildCookOverviewData,
  buildRecipeViews,
  getCookLookbackStart,
  normalizePantryItems,
  normalizeShoppingItems,
} from '@/features/cook/normalizers';
import type {
  CookOverviewData,
  RecipeView,
  ShoppingItemView,
} from '@/features/cook/types';
import { createClient } from '@/lib/supabase/server';
import type { PantryItem, Profile, Recipe, RecipeCook, ShoppingItem } from '@/types';

export async function getCookOverviewServer(
  profile: Pick<
    Profile,
    | 'id'
    | 'diet'
    | 'allergies'
    | 'cuisines'
    | 'calorie_target'
    | 'protein_target_g'
    | 'eating_out_avg_cost'
  >,
  todayIso: string,
): Promise<CookOverviewData> {
  const supabase = await createClient();
  const lookbackStart = getCookLookbackStart(todayIso);

  const [
    pantryRes,
    recipesRes,
    favoritesRes,
    shoppingRes,
    dailyNutritionRes,
    mealsRes,
    cooksRes,
  ] = await Promise.all([
    supabase
      .from('pantry_items')
      .select('*')
      .eq('user_id', profile.id)
      .order('updated_at', { ascending: false }),
    supabase
      .from('recipes')
      .select('*')
      .or(
        `user_id.eq.${profile.id},and(is_public.eq.true,verified.eq.true),user_id.is.null`,
      )
      .order('created_at', { ascending: false }),
    supabase.from('recipe_favorites').select('recipe_id').eq('user_id', profile.id),
    supabase
      .from('shopping_items')
      .select('*')
      .eq('user_id', profile.id)
      .order('is_checked', { ascending: true })
      .order('created_at', { ascending: false }),
    supabase
      .from('daily_nutrition')
      .select('kcal, protein_g')
      .eq('user_id', profile.id)
      .eq('log_date', todayIso)
      .maybeSingle(),
    supabase
      .from('meal_logs')
      .select('log_date, is_home_cooked')
      .eq('user_id', profile.id)
      .gte('log_date', lookbackStart),
    supabase
      .from('recipe_cooks')
      .select('cooked_on')
      .eq('user_id', profile.id)
      .gte('cooked_on', lookbackStart),
  ]);

  return buildCookOverviewData({
    profile,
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
}

export async function getRecipeDetailServer(
  profile: Pick<
    Profile,
    'id' | 'diet' | 'allergies' | 'calorie_target' | 'protein_target_g'
  >,
  recipeId: string,
  todayIso: string,
): Promise<{ recipe: RecipeView | null; overview: CookOverviewData | null }> {
  const supabase = await createClient();

  const [recipeRes, pantryRes, favoritesRes, dailyNutritionRes] = await Promise.all([
    supabase.from('recipes').select('*').eq('id', recipeId).maybeSingle(),
    supabase
      .from('pantry_items')
      .select('*')
      .eq('user_id', profile.id)
      .order('updated_at', { ascending: false }),
    supabase.from('recipe_favorites').select('recipe_id').eq('user_id', profile.id),
    supabase
      .from('daily_nutrition')
      .select('kcal, protein_g')
      .eq('user_id', profile.id)
      .eq('log_date', todayIso)
      .maybeSingle(),
  ]);

  if (!recipeRes.data) {
    return { recipe: null, overview: null };
  }

  const pantryItems = normalizePantryItems(
    (pantryRes.data ?? []) as PantryItem[],
    todayIso,
  );
  const favoriteSet = new Set((favoritesRes.data ?? []).map((f) => f.recipe_id));
  const calorieTarget = profile.calorie_target ?? 2000;
  const proteinTarget = profile.protein_target_g ?? 120;

  const built = buildRecipeViews({
    rawRecipes: [recipeRes.data as Recipe],
    pantryItems,
    favoriteRecipeIds: favoriteSet,
    userId: profile.id,
    todayIso,
    diet: profile.diet ?? null,
    allergies: profile.allergies ?? [],
    remainingKcal: Math.max(
      0,
      Math.round(calorieTarget - Number(dailyNutritionRes.data?.kcal ?? 0)),
    ),
    remainingProteinG: Math.max(
      0,
      Math.round(proteinTarget - Number(dailyNutritionRes.data?.protein_g ?? 0)),
    ),
  });

  return {
    recipe: built[0] ?? null,
    overview: null,
  };
}

export async function getShoppingListServer(userId: string): Promise<ShoppingItemView[]> {
  const supabase = await createClient();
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

  const recipeTitleById = new Map<string, string>(
    (recipesRes.data ?? []).map((r) => [r.id, r.title]),
  );

  return normalizeShoppingItems(
    (shoppingRes.data ?? []) as ShoppingItem[],
    recipeTitleById,
  );
}
