import 'server-only';

import { Type, type Schema } from '@google/genai';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  checkRecipeSafety,
  computePantryMatch,
  diffIsoDays,
  round1,
  scoreRecipeCandidate,
  type PantryCandidate,
  type PantryMatchSummary,
  type RecipeIngredientEntry,
  type RecipeScoreBreakdown,
  type RecipeStepEntry,
} from '@/lib/nutrition';
import { normalizeText } from '@/lib/food-engine/normalize';
import { parseFoodSegment } from '@/lib/food-engine/parser';
import { resolveParsedSegmentWithCandidates } from '@/lib/food-engine/resolver';
import type { FoodCandidate } from '@/lib/food-engine/types';
import { generateUuid } from '@/lib/utils/uuid';
import type { DietEnum } from '@/types';
import type { Database, Json } from '@/types/database';
import { buildAiCacheKey, readAiCache, writeAiCache } from './cache';
import { generateStructuredJson } from './client';
import {
  AI_TEMPERATURE_CREATIVE,
  RECIPE_LIBRARY_MATCH_THRESHOLD,
  RECIPE_LIBRARY_MIN_MATCH_COUNT,
  RECIPE_SUGGEST_DEFAULT_COUNT,
  RECIPE_SUGGEST_MAX_RESULTS,
  RECIPE_SUGGEST_PROMPT_VERSION,
} from './constants';
import {
  estimateAndPersistFoodsWithAI,
  type EstimateMissInput,
  type JsonGenerator,
} from './food-ai';
import {
  buildRecipeSuggestUserPrompt,
  RECIPE_SUGGEST_SYSTEM_PROMPT,
} from './prompts/recipe_suggest_v1';
import { checkUserAiQuota, recordAiUsage } from './quota';
import {
  aiRecipeSuggestResponseSchema,
  RECIPE_DIFFICULTIES,
  type AiRecipeItem,
  type AiRecipeSuggestResponse,
  type RecipeSuggestRequest,
} from './schemas';

const RECIPE_SUGGEST_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    recipes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          cuisine: { type: Type.STRING, nullable: true },
          servings: { type: Type.INTEGER },
          prep_min: { type: Type.INTEGER },
          cook_min: { type: Type.INTEGER },
          difficulty: {
            type: Type.STRING,
            enum: [...RECIPE_DIFFICULTIES],
          },
          ingredients: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                quantity: { type: Type.NUMBER },
                unit: { type: Type.STRING },
                optional: { type: Type.BOOLEAN },
              },
              required: ['name', 'quantity', 'unit', 'optional'],
            },
          },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                n: { type: Type.INTEGER },
                text: { type: Type.STRING },
                timer_seconds: { type: Type.INTEGER, nullable: true },
              },
              required: ['n', 'text', 'timer_seconds'],
            },
          },
          tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'title',
          'description',
          'cuisine',
          'servings',
          'prep_min',
          'cook_min',
          'difficulty',
          'ingredients',
          'steps',
          'tags',
        ],
      },
    },
  },
  required: ['recipes'],
};

export interface DbRecipeSourceRow {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  cuisine: string | null;
  diet: DietEnum | null;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  difficulty: string | null;
  ingredients: Json;
  steps: Json;
  tags: string[];
  kcal_per_serving: number | null;
  protein_per_serving: number | null;
  carbs_per_serving: number | null;
  fat_per_serving: number | null;
  source: string;
  is_public: boolean;
  verified?: boolean;
  review_status?: string;
  created_at: string;
}

export interface RecipeSuggestionPayload {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  cuisine: string | null;
  diet: DietEnum | null;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  difficulty: 'easy' | 'medium' | 'hard';
  ingredients: RecipeIngredientEntry[];
  steps: RecipeStepEntry[];
  tags: string[];
  kcal_per_serving: number;
  protein_per_serving: number;
  carbs_per_serving: number;
  fat_per_serving: number;
  source: 'ai' | 'user' | 'curated';
  verified: boolean;
  review_status: 'private' | 'pending_review' | 'approved' | 'rejected';
  is_saved: boolean;
  is_favorite: boolean;
  pantry_match: PantryMatchSummary;
  score: RecipeScoreBreakdown;
  has_unmatched_ingredients: boolean;
}

export interface RecipeSuggestEngineResponse {
  recipes: RecipeSuggestionPayload[];
  library_recommended: RecipeSuggestionPayload[];
  ai_generated: RecipeSuggestionPayload[];
  other_library: RecipeSuggestionPayload[];
  library_match_threshold: number;
  ai_calls: number;
  ai_status: 'ok' | 'library_matched' | 'quota' | 'unavailable' | 'fallback';
  ai_error_code?: 'AI_QUOTA' | 'AI_UNAVAILABLE';
  ai_message?: string;
  fallback_used: boolean;
}

export interface RecipeEngineContext {
  userId: string;
  todayIso: string;
  timezone: string;
  diet: DietEnum | null;
  allergies: string[];
  cuisines: string[];
  remainingKcal: number | null;
  remainingProteinG: number | null;
  pantryItems: PantryCandidate[];
  savedAndCuratedRecipes: DbRecipeSourceRow[];
  favoriteRecipeIds: Set<string>;
}

export interface IngredientLookupDeps {
  genericUnitOverrides: Record<string, number>;
  searchFoodCandidates: (phrases: string[]) => Promise<Map<string, FoodCandidate[]>>;
  estimateMisses: (misses: EstimateMissInput[]) => Promise<{
    status: 'ok' | 'quota' | 'unavailable';
    estimatesByIndex: Map<number, { candidate: FoodCandidate }>;
    aiCalls: number;
  }>;
}

function parseJsonIngredients(raw: Json): RecipeIngredientEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: RecipeIngredientEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!name) continue;
    entries.push({
      name,
      food_id: typeof rec.food_id === 'string' ? rec.food_id : null,
      quantity:
        typeof rec.quantity === 'number' &&
        Number.isFinite(rec.quantity) &&
        rec.quantity > 0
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
  return entries;
}

function parseJsonSteps(raw: Json): RecipeStepEntry[] {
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

async function createSupabaseIngredientLookupDeps(params: {
  supabase: SupabaseClient<Database>;
  adminClient: SupabaseClient<Database>;
  userId: string;
  timezone: string;
}): Promise<IngredientLookupDeps> {
  const { supabase, adminClient, userId, timezone } = params;
  const { data: genericRows } = await supabase
    .from('generic_units')
    .select('unit, grams');
  const genericUnitOverrides: Record<string, number> = {};
  for (const row of genericRows ?? []) {
    genericUnitOverrides[row.unit.toLowerCase()] = Number(row.grams);
  }

  return {
    genericUnitOverrides,
    searchFoodCandidates: async (phrases: string[]) => {
      const uniquePhrases = Array.from(
        new Set(phrases.map((p) => p.trim()).filter((p) => p.length >= 2)),
      );
      const rawMap = new Map<string, FoodCandidate[]>();

      await Promise.all(
        uniquePhrases.map(async (phrase) => {
          const { data } = await supabase.rpc('search_foods', { q: phrase, lim: 5 });
          const candidates: FoodCandidate[] = (data ?? []).map((row) => ({
            ...row,
            brand: row.brand ?? null,
            cuisine: row.cuisine ?? null,
            kcal_100: Number(row.kcal_100),
            protein_100: Number(row.protein_100),
            carbs_100: Number(row.carbs_100),
            fat_100: Number(row.fat_100),
            fiber_100: Number(row.fiber_100),
            default_serving_g: Number(row.default_serving_g),
          }));
          rawMap.set(normalizeText(phrase), candidates);
        }),
      );

      const allFoodIds = Array.from(
        new Set(
          Array.from(rawMap.values())
            .flat()
            .map((c) => c.id),
        ),
      );

      if (allFoodIds.length > 0) {
        const [unitsRes, aliasesRes] = await Promise.all([
          supabase
            .from('food_units')
            .select('food_id, unit, grams')
            .in('food_id', allFoodIds),
          supabase
            .from('food_aliases')
            .select('food_id, alias')
            .in('food_id', allFoodIds),
        ]);

        const unitsById = new Map<string, { unit: string; grams: number }[]>();
        for (const u of unitsRes.data ?? []) {
          const list = unitsById.get(u.food_id) ?? [];
          list.push({ unit: u.unit, grams: Number(u.grams) });
          unitsById.set(u.food_id, list);
        }

        const aliasesById = new Map<string, string[]>();
        for (const a of aliasesRes.data ?? []) {
          const list = aliasesById.get(a.food_id) ?? [];
          list.push(a.alias);
          aliasesById.set(a.food_id, list);
        }

        for (const [key, list] of rawMap.entries()) {
          rawMap.set(
            key,
            list.map((c) => ({
              ...c,
              units: unitsById.get(c.id) ?? [],
              aliases: aliasesById.get(c.id) ?? [],
            })),
          );
        }
      }

      return rawMap;
    },
    estimateMisses: async (misses: EstimateMissInput[]) => {
      const res = await estimateAndPersistFoodsWithAI({
        misses,
        userId,
        timezone,
        adminClient,
      });
      const mapped = new Map<number, { candidate: FoodCandidate }>();
      for (const [idx, val] of res.estimatesByIndex.entries()) {
        mapped.set(idx, { candidate: val.candidate });
      }
      return {
        status: res.status,
        estimatesByIndex: mapped,
        aiCalls: res.aiCalls,
      };
    },
  };
}

/**
 * Resolves all ingredients of AI-generated recipes deterministically through the Food Engine,
 * batching any unknown ingredients into at most one AI estimate call, then computes
 * per-serving macros deterministically.
 */
async function resolveAiRecipesThroughFoodEngine(params: {
  aiRecipes: AiRecipeItem[];
  diet: DietEnum | null;
  deps: IngredientLookupDeps;
}): Promise<{
  resolved: Omit<RecipeSuggestionPayload, 'pantry_match' | 'score'>[];
  extraAiCalls: number;
}> {
  const { aiRecipes, diet, deps } = params;

  const uniquePhraseSet = new Set<string>();
  for (const recipe of aiRecipes) {
    for (const ing of recipe.ingredients) {
      uniquePhraseSet.add(ing.name.trim());
    }
  }

  const candidateMap = await deps.searchFoodCandidates(Array.from(uniquePhraseSet));

  // Identify unique normalized phrases that missed DB entirely
  const missList: EstimateMissInput[] = [];
  const missKeyToIndex = new Map<string, number>();

  for (const recipe of aiRecipes) {
    for (const ing of recipe.ingredients) {
      const parsed = parseFoodSegment(`${ing.quantity} ${ing.unit} ${ing.name}`);
      const normKey = normalizeText(parsed.phrase || ing.name);
      const candidates =
        candidateMap.get(normKey) ?? candidateMap.get(normalizeText(ing.name)) ?? [];
      const firstPass = resolveParsedSegmentWithCandidates({
        segment: {
          ...parsed,
          phrase: parsed.phrase || normalizeText(ing.name),
          quantity: ing.quantity,
          unit: ing.unit,
          explicitUnit: true,
        },
        candidates,
        genericUnitOverrides: deps.genericUnitOverrides,
      });

      if (firstPass.unmatched && normKey && !missKeyToIndex.has(normKey)) {
        const idx = missList.length;
        missKeyToIndex.set(normKey, idx);
        missList.push({
          index: idx,
          phrase: parsed.phrase || ing.name.trim(),
          preparation: parsed.preparation ?? null,
          unitHint: ing.unit || null,
        });
      }
    }
  }

  let extraAiCalls = 0;
  const estimatedByMissKey = new Map<string, FoodCandidate>();
  if (missList.length > 0) {
    const estRes = await deps.estimateMisses(missList.slice(0, 18));
    extraAiCalls += estRes.aiCalls;
    for (const [normKey, idx] of missKeyToIndex.entries()) {
      const found = estRes.estimatesByIndex.get(idx);
      if (found) {
        estimatedByMissKey.set(normKey, found.candidate);
      }
    }
  }

  const resolved: Omit<RecipeSuggestionPayload, 'pantry_match' | 'score'>[] = [];

  for (const recipe of aiRecipes) {
    let totalKcal = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;
    let hasUnmatched = false;

    const resolvedIngredients: RecipeIngredientEntry[] = recipe.ingredients.map((ing) => {
      const parsed = parseFoodSegment(`${ing.quantity} ${ing.unit} ${ing.name}`);
      const normKey = normalizeText(parsed.phrase || ing.name);
      const dbCandidates =
        candidateMap.get(normKey) ?? candidateMap.get(normalizeText(ing.name)) ?? [];
      const estCandidate = estimatedByMissKey.get(normKey);
      const candidates =
        dbCandidates.length > 0 ? dbCandidates : estCandidate ? [estCandidate] : [];

      const item = resolveParsedSegmentWithCandidates({
        segment: {
          ...parsed,
          phrase: parsed.phrase || normalizeText(ing.name),
          quantity: ing.quantity,
          unit: ing.unit,
          explicitUnit: true,
        },
        candidates,
        genericUnitOverrides: deps.genericUnitOverrides,
      });

      if (item.unmatched) {
        hasUnmatched = true;
      } else {
        totalKcal += item.kcal;
        totalProtein += item.protein_g;
        totalCarbs += item.carbs_g;
        totalFat += item.fat_g;
      }

      const matchedCandidate = candidates.find((c) => c.id === item.food_id);

      return {
        name: ing.name,
        food_id: item.food_id,
        quantity: ing.quantity,
        unit: ing.unit,
        grams: Math.max(1, round1(item.grams || 50)),
        optional: Boolean(ing.optional),
        aliases: matchedCandidate?.aliases ?? [],
      };
    });

    const servings = Math.max(1, recipe.servings || 2);

    resolved.push({
      id: generateUuid(),
      user_id: null,
      title: recipe.title,
      description: recipe.description || null,
      cuisine: recipe.cuisine ?? null,
      diet,
      servings,
      prep_min: recipe.prep_min,
      cook_min: recipe.cook_min,
      difficulty: recipe.difficulty,
      ingredients: resolvedIngredients,
      steps: recipe.steps.map((s, idx) => ({
        n: s.n || idx + 1,
        text: s.text,
        timer_seconds: s.timer_seconds ?? null,
      })),
      tags: Array.from(
        new Set(recipe.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)),
      ),
      kcal_per_serving: round1(totalKcal / servings),
      protein_per_serving: round1(totalProtein / servings),
      carbs_per_serving: round1(totalCarbs / servings),
      fat_per_serving: round1(totalFat / servings),
      source: 'ai',
      verified: false,
      review_status: 'pending_review',
      is_saved: true,
      is_favorite: false,
      has_unmatched_ingredients: hasUnmatched,
    });
  }

  return { resolved, extraAiCalls };
}

function matchesRequestConstraints(
  recipe: {
    tags: string[];
    prep_min: number | null;
    cook_min: number | null;
    protein_per_serving: number;
    cuisine: string | null;
    difficulty: string;
  },
  request: RecipeSuggestRequest,
): boolean {
  if (request.meal_type) {
    const hasMealTag =
      recipe.tags.length === 0 ||
      recipe.tags.some((t) => t.toLowerCase() === request.meal_type);
    if (!hasMealTag) return false;
  }

  if (request.max_minutes) {
    const totalMin = (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0);
    if (totalMin > request.max_minutes) return false;
  }

  if (request.high_protein && recipe.protein_per_serving < 15) {
    return false;
  }

  if (request.skill && recipe.difficulty !== request.skill) {
    if (request.skill === 'easy' && recipe.difficulty !== 'easy') return false;
    if (request.skill === 'medium' && recipe.difficulty === 'hard') return false;
  }

  if (request.cuisines && request.cuisines.length > 0 && recipe.cuisine) {
    const wanted = new Set(request.cuisines.map((c) => c.toLowerCase()));
    if (!wanted.has(recipe.cuisine.toLowerCase())) return false;
  }

  return true;
}

/**
 * Core testable Recipe Engine orchestrator (`05_AI_AND_FOOD_ENGINE.md` §5).
 */
export async function runRecipeSuggestionEngine(params: {
  context: RecipeEngineContext;
  request: RecipeSuggestRequest;
  lookupDeps: IngredientLookupDeps;
  readCache?: (key: string) => Promise<AiRecipeSuggestResponse | null>;
  writeCache?: (key: string, response: AiRecipeSuggestResponse) => Promise<void>;
  checkQuota?: () => Promise<{ allowed: boolean }>;
  recordUsage?: (
    status: 'ok' | 'error' | 'quota' | 'cache_hit',
    latencyMs?: number,
  ) => Promise<void>;
  generateRecipesJson?: JsonGenerator;
  persistAiRecipes?: (recipes: RecipeSuggestionPayload[]) => Promise<void>;
}): Promise<RecipeSuggestEngineResponse> {
  const { context, request, lookupDeps } = params;

  const prioritizedPantry = [...context.pantryItems]
    .filter((item) => {
      if (request.pantry_ids && request.pantry_ids.length > 0) {
        return request.pantry_ids.includes(item.id);
      }
      if (!item.expires_on) return true;
      return diffIsoDays(context.todayIso, item.expires_on) >= 0;
    })
    .sort((a, b) => {
      const aExp = a.expires_on ? diffIsoDays(context.todayIso, a.expires_on) : 999;
      const bExp = b.expires_on ? diffIsoDays(context.todayIso, b.expires_on) : 999;
      if (aExp !== bExp) return aExp - bExp;
      return Number(a.is_staple) - Number(b.is_staple);
    });

  // 1. Evaluate Recipe Library (curated + approved public + user saved/prior AI) deterministically first
  const dbCandidates: Omit<RecipeSuggestionPayload, 'pantry_match' | 'score'>[] =
    context.savedAndCuratedRecipes.map((row) => {
      const ingredients = parseJsonIngredients(row.ingredients);
      const steps = parseJsonSteps(row.steps);
      const difficulty =
        row.difficulty === 'medium' || row.difficulty === 'hard'
          ? row.difficulty
          : 'easy';
      const source =
        row.source === 'curated' || row.source === 'user' ? row.source : 'ai';
      const verified = Boolean(row.verified) || source === 'curated';
      const reviewStatus =
        row.review_status === 'pending_review' ||
        row.review_status === 'approved' ||
        row.review_status === 'rejected'
          ? row.review_status
          : source === 'curated'
            ? 'approved'
            : 'private';

      return {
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
        kcal_per_serving: Number(row.kcal_per_serving ?? 0),
        protein_per_serving: Number(row.protein_per_serving ?? 0),
        carbs_per_serving: Number(row.carbs_per_serving ?? 0),
        fat_per_serving: Number(row.fat_per_serving ?? 0),
        source,
        verified,
        review_status: reviewStatus,
        is_saved: row.user_id === context.userId || context.favoriteRecipeIds.has(row.id),
        is_favorite: context.favoriteRecipeIds.has(row.id),
        has_unmatched_ingredients: false,
      };
    });

  const scoreRawCandidates = (
    rawList: Omit<RecipeSuggestionPayload, 'pantry_match' | 'score'>[],
  ): RecipeSuggestionPayload[] => {
    const seenTitles = new Set<string>();
    const deduped: typeof rawList = [];
    for (const item of rawList) {
      const key = item.title.trim().toLowerCase();
      if (!key || seenTitles.has(key)) continue;
      seenTitles.add(key);
      deduped.push(item);
    }

    const safeOnly = deduped.filter(
      (r) =>
        checkRecipeSafety(
          {
            title: r.title,
            description: r.description,
            diet: context.diet,
            carbs_per_serving: r.carbs_per_serving,
            ingredients: r.ingredients,
          },
          {
            allergies: context.allergies,
            diet: context.diet,
          },
        ).safe,
    );

    const matchingConstraints = safeOnly.filter((r) =>
      matchesRequestConstraints(r, request),
    );
    const workingPool =
      matchingConstraints.length > 0 || safeOnly.length === 0
        ? matchingConstraints
        : safeOnly;

    const scored = workingPool.map((recipe) => {
      const pantryMatch = computePantryMatch(
        recipe.ingredients,
        context.pantryItems,
        context.todayIso,
      );
      const totalMinutes =
        recipe.prep_min !== null || recipe.cook_min !== null
          ? (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0)
          : null;

      const score = scoreRecipeCandidate({
        pantryMatchRatio: pantryMatch.pantryMatchRatio,
        kcalPerServing: recipe.kcal_per_serving,
        proteinPerServing: recipe.protein_per_serving,
        totalMinutes,
        usesExpiringItem: pantryMatch.usesExpiringItem,
        remainingKcal: context.remainingKcal,
        remainingProteinG: context.remainingProteinG,
        maxMinutes: request.max_minutes ?? 40,
      });

      return {
        ...recipe,
        pantry_match: pantryMatch,
        score,
      };
    });

    scored.sort((a, b) => b.score.score - a.score.score);
    return scored;
  };

  const scoredDbPool = scoreRawCandidates(dbCandidates);
  const libraryPool = scoredDbPool.filter((r) => r.source !== 'ai' || r.verified);
  const existingAiPool = scoredDbPool.filter((r) => r.source === 'ai' && !r.verified);

  const libraryRecommended = libraryPool.filter(
    (r) => r.pantry_match.pantryMatchRatio >= RECIPE_LIBRARY_MATCH_THRESHOLD,
  );
  const otherLibrary = libraryPool.filter(
    (r) => r.pantry_match.pantryMatchRatio < RECIPE_LIBRARY_MATCH_THRESHOLD,
  );

  // 2. Decide whether AI needs to be invoked:
  //    - 'fallback': never call AI
  //    - 'auto': only call AI when pantry has items AND < 3 library recipes match >= 70%
  //    - 'ai_more': user explicitly requested more AI-curated ideas even after library matches
  let aiRecipes: AiRecipeItem[] = [];
  let aiCalls = 0;
  let aiStatus: 'ok' | 'library_matched' | 'quota' | 'unavailable' | 'fallback' =
    request.mode === 'fallback' ? 'fallback' : 'library_matched';
  let aiErrorCode: 'AI_QUOTA' | 'AI_UNAVAILABLE' | undefined;
  let aiMessage: string | undefined;

  const hasEnoughLibraryMatches =
    libraryRecommended.length >= RECIPE_LIBRARY_MIN_MATCH_COUNT;

  const shouldTryAi =
    prioritizedPantry.length > 0 &&
    (request.mode === 'ai_more' || (request.mode === 'auto' && !hasEnoughLibraryMatches));

  if (request.mode === 'auto' && hasEnoughLibraryMatches) {
    aiMessage = `Matched ${libraryRecommended.length} recipes from our library (70%+ pantry match, 0 AI calls).`;
  }

  if (shouldTryAi) {
    const activeCuisines =
      request.cuisines && request.cuisines.length > 0
        ? request.cuisines
        : context.cuisines;

    const combinedAvoidTitles = Array.from(
      new Set([
        ...(request.avoid_titles ?? []),
        ...libraryRecommended.slice(0, 8).map((r) => r.title),
        ...existingAiPool.slice(0, 6).map((r) => r.title),
      ]),
    );

    const promptPayload = {
      pantry: prioritizedPantry.map((p) => ({
        name: p.name,
        quantity: p.quantity,
        unit: p.unit,
      })),
      diet: context.diet,
      allergies: context.allergies,
      cuisines: activeCuisines,
      max_minutes: request.max_minutes ?? null,
      skill: request.skill ?? null,
      remaining: {
        kcal: context.remainingKcal,
        protein_g: context.remainingProteinG,
      },
      meal_type: request.meal_type ?? null,
      high_protein: Boolean(request.high_protein),
      count: RECIPE_SUGGEST_DEFAULT_COUNT,
      avoid_titles: combinedAvoidTitles,
    };

    const cacheKeyInput = JSON.stringify({
      pantry: prioritizedPantry.map((p) => normalizeText(p.name)).sort(),
      diet: context.diet,
      allergies: [...context.allergies].map(normalizeText).sort(),
      cuisines: [...activeCuisines].map(normalizeText).sort(),
      max_minutes: request.max_minutes ?? null,
      skill: request.skill ?? null,
      meal_type: request.meal_type ?? null,
      high_protein: Boolean(request.high_protein),
      avoid_count: request.mode === 'ai_more' ? combinedAvoidTitles.length : 0,
      kcalBucket:
        context.remainingKcal !== null
          ? Math.round(context.remainingKcal / 150) * 150
          : null,
      proteinBucket:
        context.remainingProteinG !== null
          ? Math.round(context.remainingProteinG / 15) * 15
          : null,
    });

    const cacheKey = buildAiCacheKey({
      feature: 'recipes',
      promptVersion: RECIPE_SUGGEST_PROMPT_VERSION,
      normalizedInput: cacheKeyInput,
    });

    const cached =
      !request.refresh && params.readCache ? await params.readCache(cacheKey) : null;

    if (cached) {
      aiRecipes = cached.recipes;
      aiStatus = 'ok';
      if (params.recordUsage) {
        await params.recordUsage('cache_hit', 0);
      }
    } else {
      const quota = params.checkQuota ? await params.checkQuota() : { allowed: true };
      if (!quota.allowed) {
        aiStatus = 'quota';
        aiErrorCode = 'AI_QUOTA';
        aiMessage =
          'Daily AI limit reached — showing best matches from saved and curated recipes.';
        if (params.recordUsage) {
          await params.recordUsage('quota', 0);
        }
      } else {
        const generator = params.generateRecipesJson ?? generateStructuredJson;
        try {
          const genResult = await generator<AiRecipeSuggestResponse>({
            feature: 'recipes',
            systemPrompt: RECIPE_SUGGEST_SYSTEM_PROMPT,
            userPrompt: buildRecipeSuggestUserPrompt(promptPayload),
            responseSchema: RECIPE_SUGGEST_GEMINI_SCHEMA,
            zodSchema: aiRecipeSuggestResponseSchema,
            temperature: AI_TEMPERATURE_CREATIVE,
            itemCount: RECIPE_SUGGEST_DEFAULT_COUNT,
          });
          aiCalls += 1;
          aiRecipes = genResult.data.recipes;
          aiStatus = 'ok';

          if (params.recordUsage) {
            await params.recordUsage('ok', genResult.latencyMs);
          }
          if (params.writeCache) {
            await params.writeCache(cacheKey, genResult.data);
          }
        } catch {
          aiCalls += 1;
          aiStatus = 'unavailable';
          aiErrorCode = 'AI_UNAVAILABLE';
          aiMessage =
            'AI kitchen assistant unavailable — showing best matches from saved and curated recipes.';
          if (params.recordUsage) {
            await params.recordUsage('error');
          }
        }
      }
    }
  }

  let freshlyGeneratedAi: RecipeSuggestionPayload[] = [];
  if (aiRecipes.length > 0) {
    const resolvedAi = await resolveAiRecipesThroughFoodEngine({
      aiRecipes,
      diet: context.diet,
      deps: lookupDeps,
    });
    aiCalls += resolvedAi.extraAiCalls;

    const existingTitleSet = new Set(
      scoredDbPool.map((r) => r.title.trim().toLowerCase()),
    );
    const freshUnscored = resolvedAi.resolved
      .filter((r) => !existingTitleSet.has(r.title.trim().toLowerCase()))
      .map((r) => ({ ...r, user_id: context.userId }));

    freshlyGeneratedAi = scoreRawCandidates(freshUnscored);

    if (freshlyGeneratedAi.length > 0 && params.persistAiRecipes) {
      await params.persistAiRecipes(freshlyGeneratedAi);
    }

    if (!aiMessage && freshlyGeneratedAi.length > 0) {
      aiMessage = `Curated ${freshlyGeneratedAi.length} new AI ${
        freshlyGeneratedAi.length === 1 ? 'recipe' : 'recipes'
      } and submitted for recipe library review.`;
    }
  }

  const aiGeneratedCombined = [
    ...freshlyGeneratedAi,
    ...existingAiPool.filter(
      (existing) =>
        !freshlyGeneratedAi.some(
          (fresh) => fresh.title.toLowerCase() === existing.title.toLowerCase(),
        ),
    ),
  ];

  const topLibraryRecommended = libraryRecommended.slice(0, 6);
  const topAiGenerated = aiGeneratedCombined.slice(0, RECIPE_SUGGEST_MAX_RESULTS);
  const topOtherLibrary = otherLibrary.slice(0, 6);

  const combinedFlat = [...topLibraryRecommended, ...topAiGenerated, ...topOtherLibrary];

  return {
    recipes: combinedFlat,
    library_recommended: topLibraryRecommended,
    ai_generated: topAiGenerated,
    other_library: topOtherLibrary,
    library_match_threshold: RECIPE_LIBRARY_MATCH_THRESHOLD,
    ai_calls: aiCalls,
    ai_status: aiStatus,
    ...(aiErrorCode ? { ai_error_code: aiErrorCode } : {}),
    ...(aiMessage ? { ai_message: aiMessage } : {}),
    fallback_used:
      aiStatus === 'quota' || aiStatus === 'unavailable' || aiStatus === 'fallback',
  };
}

/**
 * Full server entrypoint used by `POST /api/ai/recipes`.
 */
export async function generateAndResolveRecipes(params: {
  supabase: SupabaseClient<Database>;
  adminClient: SupabaseClient<Database>;
  userId: string;
  todayIso: string;
  request: RecipeSuggestRequest;
}): Promise<RecipeSuggestEngineResponse> {
  const { supabase, adminClient, userId, todayIso, request } = params;

  const [profileRes, dailyNutritionRes, pantryRes, recipesRes, favoritesRes] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('timezone, diet, allergies, cuisines, calorie_target, protein_target_g')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('daily_nutrition')
        .select('kcal, protein_g')
        .eq('user_id', userId)
        .eq('log_date', todayIso)
        .maybeSingle(),
      supabase
        .from('pantry_items')
        .select(
          'id, food_id, name, quantity, unit, grams, category, expires_on, is_staple',
        )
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
    ]);

  const profile = profileRes.data;
  const timezone = profile?.timezone ?? 'UTC';
  const calorieTarget = profile?.calorie_target ?? 2000;
  const proteinTarget = profile?.protein_target_g ?? 120;

  const eatenKcal = Number(dailyNutritionRes.data?.kcal ?? 0);
  const eatenProtein = Number(dailyNutritionRes.data?.protein_g ?? 0);

  const pantryItems: PantryCandidate[] = (pantryRes.data ?? []).map((row) => ({
    id: row.id,
    food_id: row.food_id,
    name: row.name,
    quantity: row.quantity !== null ? Number(row.quantity) : null,
    unit: row.unit,
    grams: row.grams !== null ? Number(row.grams) : null,
    category: row.category,
    expires_on: row.expires_on,
    is_staple: Boolean(row.is_staple),
  }));

  const lookupDeps = await createSupabaseIngredientLookupDeps({
    supabase,
    adminClient,
    userId,
    timezone,
  });

  const context: RecipeEngineContext = {
    userId,
    todayIso,
    timezone,
    diet: (profile?.diet ?? null) as DietEnum | null,
    allergies: profile?.allergies ?? [],
    cuisines: profile?.cuisines ?? [],
    remainingKcal: Math.max(0, Math.round(calorieTarget - eatenKcal)),
    remainingProteinG: Math.max(0, Math.round(proteinTarget - eatenProtein)),
    pantryItems,
    savedAndCuratedRecipes: (recipesRes.data ?? []) as DbRecipeSourceRow[],
    favoriteRecipeIds: new Set((favoritesRes.data ?? []).map((f) => f.recipe_id)),
  };

  return runRecipeSuggestionEngine({
    context,
    request,
    lookupDeps,
    readCache: (key) =>
      readAiCache<AiRecipeSuggestResponse>({
        adminClient,
        key,
        schema: aiRecipeSuggestResponseSchema,
      }),
    writeCache: (key, response) =>
      writeAiCache({
        adminClient,
        key,
        feature: 'recipes',
        response: response as unknown as NonNullable<Json>,
      }),
    checkQuota: () =>
      checkUserAiQuota({
        adminClient,
        userId,
        timezone,
      }),
    recordUsage: (status, latencyMs) =>
      recordAiUsage({
        adminClient,
        userId,
        feature: 'recipes',
        status,
        latencyMs: latencyMs ?? null,
      }),
    persistAiRecipes: async (generated) => {
      if (generated.length === 0) return;
      const rows = generated.map((r) => ({
        id: r.id,
        user_id: userId,
        title: r.title,
        description: r.description,
        cuisine: r.cuisine,
        diet: r.diet,
        servings: r.servings,
        prep_min: r.prep_min,
        cook_min: r.cook_min,
        difficulty: r.difficulty,
        ingredients: r.ingredients as unknown as NonNullable<Json>,
        steps: r.steps as unknown as NonNullable<Json>,
        tags: r.tags,
        kcal_per_serving: r.kcal_per_serving,
        protein_per_serving: r.protein_per_serving,
        carbs_per_serving: r.carbs_per_serving,
        fat_per_serving: r.fat_per_serving,
        source: 'ai',
        is_public: false,
        verified: false,
        review_status: 'pending_review',
      }));
      await adminClient.from('recipes').insert(rows);
    },
  });
}
