import {
  checkRecipeSafety,
  computeHomeCookingStats,
  computePantryMatch,
  COOKING_CATEGORIES,
  getPantryExpiryStatus,
  inferFoodCategory,
  scoreRecipeCandidate,
  shiftIsoDate,
  type CookingCategory,
  type PantryCandidate,
  type RecipeIngredientEntry,
  type RecipeStepEntry,
} from '@/lib/nutrition';
import type {
  DietEnum,
  PantryItem,
  Profile,
  Recipe,
  RecipeCook,
  ShoppingItem,
} from '@/types';
import type { Json } from '@/types/database';
import type {
  CookOverviewData,
  PantryItemView,
  RecipeView,
  ShoppingItemView,
} from './types';

function coerceCategory(
  raw: string | null | undefined,
  fallbackName: string,
): CookingCategory {
  if (raw && (COOKING_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as CookingCategory;
  }
  return inferFoodCategory(fallbackName);
}

export function parseRecipeIngredientsJson(raw: Json): RecipeIngredientEntry[] {
  if (!Array.isArray(raw)) return [];
  const list: RecipeIngredientEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!name) continue;
    list.push({
      name,
      food_id: typeof rec.food_id === 'string' ? rec.food_id : null,
      quantity:
        typeof rec.quantity === 'number' && Number.isFinite(rec.quantity) && rec.quantity > 0
          ? rec.quantity
          : 1,
      unit: typeof rec.unit === 'string' && rec.unit.trim() ? rec.unit.trim() : 'g',
      grams:
        typeof rec.grams === 'number' && Number.isFinite(rec.grams) && rec.grams >= 0
          ? rec.grams
          : 50,
      optional: Boolean(rec.optional),
    });
  }
  return list;
}

export function parseRecipeStepsJson(raw: Json): RecipeStepEntry[] {
  if (!Array.isArray(raw)) return [];
  const steps: RecipeStepEntry[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const rec = item as Record<string, unknown>;
    const text = typeof rec.text === 'string' ? rec.text.trim() : '';
    if (!text) return;
    steps.push({
      n: typeof rec.n === 'number' && rec.n > 0 ? Math.round(rec.n) : idx + 1,
      text,
      timer_seconds:
        typeof rec.timer_seconds === 'number' && rec.timer_seconds > 0
          ? Math.round(rec.timer_seconds)
          : null,
    });
  });
  return steps;
}

export function normalizePantryItems(
  rows: readonly PantryItem[],
  todayIso: string,
): PantryItemView[] {
  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    food_id: row.food_id,
    name: row.name,
    quantity: row.quantity !== null ? Number(row.quantity) : null,
    unit: row.unit,
    grams: row.grams !== null ? Number(row.grams) : null,
    category: coerceCategory(row.category, row.name),
    expires_on: row.expires_on,
    expiry_status: getPantryExpiryStatus(row.expires_on, todayIso),
    is_staple: Boolean(row.is_staple),
    updated_at: row.updated_at,
  }));
}

export function toPantryCandidates(items: readonly PantryItemView[]): PantryCandidate[] {
  return items.map((p) => ({
    id: p.id,
    food_id: p.food_id,
    name: p.name,
    quantity: p.quantity,
    unit: p.unit,
    grams: p.grams,
    category: p.category,
    expires_on: p.expires_on,
    is_staple: p.is_staple,
  }));
}

export function buildRecipeViews(params: {
  rawRecipes: readonly Recipe[];
  pantryItems: readonly PantryItemView[];
  favoriteRecipeIds: Set<string>;
  userId: string;
  todayIso: string;
  diet: DietEnum | null;
  allergies: readonly string[];
  remainingKcal: number | null;
  remainingProteinG: number | null;
}): RecipeView[] {
  const pantryCandidates = toPantryCandidates(params.pantryItems);
  const views: RecipeView[] = [];

  for (const row of params.rawRecipes) {
    const ingredients = parseRecipeIngredientsJson(row.ingredients);
    const steps = parseRecipeStepsJson(row.steps);
    const carbsPerServing = Number(row.carbs_per_serving ?? 0);

    const safety = checkRecipeSafety(
      {
        title: row.title,
        description: row.description,
        diet: params.diet,
        carbs_per_serving: carbsPerServing,
        ingredients,
      },
      {
        allergies: params.allergies,
        diet: params.diet,
      },
    );

    // Always keep user's explicitly created/saved recipes visible if they made them?
    // Safety rule in 05_AI_AND_FOOD_ENGINE.md §5 & 06_DEVELOPMENT_PLAN.md: hide any recipe containing a user's allergen.
    if (!safety.safe) {
      continue;
    }

    const pantryMatch = computePantryMatch(
      ingredients,
      pantryCandidates,
      params.todayIso,
    );
    const totalMinutes =
      row.prep_min !== null || row.cook_min !== null
        ? (row.prep_min ?? 0) + (row.cook_min ?? 0)
        : null;

    const kcalPerServing = Number(row.kcal_per_serving ?? 0);
    const proteinPerServing = Number(row.protein_per_serving ?? 0);

    const score = scoreRecipeCandidate({
      pantryMatchRatio: pantryMatch.pantryMatchRatio,
      kcalPerServing,
      proteinPerServing,
      totalMinutes,
      usesExpiringItem: pantryMatch.usesExpiringItem,
      remainingKcal: params.remainingKcal,
      remainingProteinG: params.remainingProteinG,
      maxMinutes: 40,
    });

    const difficulty =
      row.difficulty === 'medium' || row.difficulty === 'hard'
        ? row.difficulty
        : 'easy';
    const source =
      row.source === 'curated' || row.source === 'user' ? row.source : 'ai';
    const reviewStatus =
      row.review_status === 'pending_review' ||
      row.review_status === 'approved' ||
      row.review_status === 'rejected'
        ? row.review_status
        : source === 'curated'
          ? 'approved'
          : 'private';

    views.push({
      id: row.id,
      user_id: row.user_id,
      title: row.title,
      description: row.description,
      cuisine: row.cuisine,
      diet: row.diet,
      servings: Math.max(1, row.servings || 1),
      prep_min: row.prep_min,
      cook_min: row.cook_min,
      difficulty,
      ingredients,
      steps,
      tags: row.tags ?? [],
      kcal_per_serving: kcalPerServing,
      protein_per_serving: proteinPerServing,
      carbs_per_serving: carbsPerServing,
      fat_per_serving: Number(row.fat_per_serving ?? 0),
      source,
      verified: Boolean(row.verified) || source === 'curated',
      review_status: reviewStatus,
      is_saved: row.user_id === params.userId || params.favoriteRecipeIds.has(row.id),
      is_favorite: params.favoriteRecipeIds.has(row.id),
      pantry_match: pantryMatch,
      score,
    });
  }

  views.sort((a, b) => b.score.score - a.score.score);
  return views;
}

export function normalizeShoppingItems(
  rows: readonly ShoppingItem[],
  recipeTitleById: Map<string, string>,
): ShoppingItemView[] {
  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    quantity: row.quantity !== null ? Number(row.quantity) : null,
    unit: row.unit,
    category: coerceCategory(row.category, row.name),
    recipe_id: row.recipe_id,
    recipe_title: row.recipe_id ? (recipeTitleById.get(row.recipe_id) ?? null) : null,
    is_checked: Boolean(row.is_checked),
    created_at: row.created_at,
  }));
}

export function buildCookOverviewData(params: {
  profile: Pick<
    Profile,
    | 'id'
    | 'diet'
    | 'allergies'
    | 'cuisines'
    | 'calorie_target'
    | 'protein_target_g'
    | 'eating_out_avg_cost'
  >;
  todayIso: string;
  eatenTodayKcal: number;
  eatenTodayProteinG: number;
  pantryRows: readonly PantryItem[];
  recipeRows: readonly Recipe[];
  favoriteIds: readonly string[];
  shoppingRows: readonly ShoppingItem[];
  recentMeals: readonly { log_date: string; is_home_cooked: boolean }[];
  recentCooks: readonly Pick<RecipeCook, 'cooked_on'>[];
}): CookOverviewData {
  const { profile, todayIso } = params;
  const calorieTarget = profile.calorie_target ?? 2000;
  const proteinTarget = profile.protein_target_g ?? 120;
  const remainingKcal = Math.max(0, Math.round(calorieTarget - params.eatenTodayKcal));
  const remainingProteinG = Math.max(
    0,
    Math.round(proteinTarget - params.eatenTodayProteinG),
  );

  const pantryItems = normalizePantryItems(params.pantryRows, todayIso);
  const favoriteSet = new Set(params.favoriteIds);
  const diet = (profile.diet ?? null) as DietEnum | null;
  const allergies = profile.allergies ?? [];

  const recipes = buildRecipeViews({
    rawRecipes: params.recipeRows,
    pantryItems,
    favoriteRecipeIds: favoriteSet,
    userId: profile.id,
    todayIso,
    diet,
    allergies,
    remainingKcal,
    remainingProteinG,
  });

  const recipeTitleById = new Map<string, string>(
    params.recipeRows.map((r) => [r.id, r.title]),
  );
  const shoppingItems = normalizeShoppingItems(params.shoppingRows, recipeTitleById);

  const eatingOutAvgCost =
    profile.eating_out_avg_cost !== null && profile.eating_out_avg_cost !== undefined
      ? Number(profile.eating_out_avg_cost)
      : null;

  const homeCookingStats = computeHomeCookingStats({
    meals: params.recentMeals,
    cookedDates: params.recentCooks.map((c) => c.cooked_on),
    todayIso,
    eatingOutAvgCost,
  });

  return {
    pantryItems,
    recipes,
    favoriteRecipeIds: params.favoriteIds.slice(),
    shoppingItems,
    homeCookingStats,
    remainingKcal,
    remainingProteinG,
    eatingOutAvgCost,
    diet,
    allergies,
    cuisines: profile.cuisines ?? [],
  };
}

export function getCookLookbackStart(todayIso: string): string {
  return shiftIsoDate(todayIso, -45);
}
