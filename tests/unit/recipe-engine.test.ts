import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  runRecipeSuggestionEngine,
  type DbRecipeSourceRow,
  type IngredientLookupDeps,
  type RecipeEngineContext,
} from '@/lib/ai/recipe-ai';
import type { AiRecipeSuggestResponse } from '@/lib/ai/schemas';
import type { FoodCandidate } from '@/lib/food-engine/types';
import type { PantryCandidate } from '@/lib/nutrition';

function makeFood(
  id: string,
  name: string,
  kcal_100: number,
  protein_100: number,
  carbs_100: number,
  fat_100: number,
  units: { unit: string; grams: number }[] = [],
): FoodCandidate {
  return {
    id,
    name,
    brand: null,
    cuisine: 'Indian',
    kcal_100,
    protein_100,
    carbs_100,
    fat_100,
    fiber_100: 2,
    is_liquid: false,
    default_serving_g: 100,
    default_serving_label: '100 g',
    source: 'seed',
    verified: true,
    units,
    aliases: [],
  };
}

describe('Phase 7 Recipe Engine (70% library-first matching + AI curation + review + safety)', () => {
  const eightPantryItems: PantryCandidate[] = [
    {
      id: '1',
      food_id: null,
      name: 'Paneer',
      quantity: 250,
      unit: 'g',
      grams: 250,
      expires_on: '2026-12-17',
      is_staple: false,
    },
    {
      id: '2',
      food_id: null,
      name: 'Onion',
      quantity: 3,
      unit: 'piece',
      grams: 300,
      expires_on: null,
      is_staple: false,
    },
    {
      id: '3',
      food_id: null,
      name: 'Tomato',
      quantity: 4,
      unit: 'piece',
      grams: 360,
      expires_on: null,
      is_staple: false,
    },
    {
      id: '4',
      food_id: null,
      name: 'Spinach',
      quantity: 200,
      unit: 'g',
      grams: 200,
      expires_on: null,
      is_staple: false,
    },
    {
      id: '5',
      food_id: null,
      name: 'Rolled oats',
      quantity: 500,
      unit: 'g',
      grams: 500,
      expires_on: null,
      is_staple: false,
    },
    {
      id: '6',
      food_id: null,
      name: 'Chickpeas',
      quantity: 400,
      unit: 'g',
      grams: 400,
      expires_on: null,
      is_staple: false,
    },
    {
      id: '7',
      food_id: null,
      name: 'Whole wheat bread',
      quantity: 6,
      unit: 'slice',
      grams: 168,
      expires_on: null,
      is_staple: false,
    },
    {
      id: '8',
      food_id: null,
      name: 'Olive oil',
      quantity: 250,
      unit: 'ml',
      grams: 250,
      expires_on: null,
      is_staple: true,
    },
  ];

  const curatedSample: DbRecipeSourceRow[] = (
    JSON.parse(
      readFileSync(resolve(process.cwd(), 'supabase/seed/recipes.json'), 'utf8'),
    ) as Array<{
      title: string;
      description: string;
      cuisine: string;
      diet:
        | 'omnivore'
        | 'vegetarian'
        | 'eggetarian'
        | 'vegan'
        | 'pescatarian'
        | 'keto'
        | 'other';
      servings: number;
      prep_min: number;
      cook_min: number;
      difficulty: string;
      ingredients: unknown;
      steps: unknown;
      tags: string[];
      kcal_per_serving: number;
      protein_per_serving: number;
      carbs_per_serving: number;
      fat_per_serving: number;
    }>
  ).map((r, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    user_id: null,
    title: r.title,
    description: r.description,
    cuisine: r.cuisine,
    diet: r.diet,
    servings: r.servings,
    prep_min: r.prep_min,
    cook_min: r.cook_min,
    difficulty: r.difficulty,
    ingredients: r.ingredients as DbRecipeSourceRow['ingredients'],
    steps: r.steps as DbRecipeSourceRow['steps'],
    tags: r.tags,
    kcal_per_serving: r.kcal_per_serving,
    protein_per_serving: r.protein_per_serving,
    carbs_per_serving: r.carbs_per_serving,
    fat_per_serving: r.fat_per_serving,
    source: 'curated',
    is_public: true,
    verified: true,
    review_status: 'approved',
    created_at: '2026-12-16T00:00:00.000Z',
  }));

  const lookupDeps: IngredientLookupDeps = {
    genericUnitOverrides: { g: 1, ml: 1, tbsp: 15, tsp: 5, cup: 240 },
    searchFoodCandidates: async () =>
      new Map<string, FoodCandidate[]>([
        ['paneer', [makeFood('f-paneer', 'Paneer', 265, 18.3, 1.2, 20.8)]],
        [
          'onion',
          [
            makeFood('f-onion', 'Onion', 40, 1.1, 9.3, 0.1, [
              { unit: 'piece', grams: 100 },
            ]),
          ],
        ],
        [
          'tomato',
          [
            makeFood('f-tomato', 'Tomato', 18, 0.9, 3.9, 0.2, [
              { unit: 'piece', grams: 90 },
            ]),
          ],
        ],
        ['spinach', [makeFood('f-spinach', 'Spinach', 23, 2.9, 3.6, 0.4)]],
        ['olive oil', [makeFood('f-oil', 'Olive oil', 884, 0, 0, 100)]],
        ['peanuts', [makeFood('f-peanut', 'Peanuts', 567, 25.8, 16.1, 49.2)]],
      ]),
    estimateMisses: async () => ({
      status: 'ok',
      estimatesByIndex: new Map(),
      aiCalls: 0,
    }),
  };

  it('uses library recipes first with 0 AI calls when 3+ library recipes match >= 70% of pantry', async () => {
    const context: RecipeEngineContext = {
      userId: 'user-1',
      todayIso: '2026-12-16',
      timezone: 'UTC',
      diet: 'vegetarian',
      allergies: ['peanuts'],
      cuisines: [],
      remainingKcal: 850,
      remainingProteinG: 50,
      pantryItems: eightPantryItems,
      savedAndCuratedRecipes: curatedSample,
      favoriteRecipeIds: new Set(),
    };

    const generateMock = vi.fn();

    const result = await runRecipeSuggestionEngine({
      context,
      request: { high_protein: false, mode: 'auto', refresh: false },
      lookupDeps,
      generateRecipesJson: generateMock,
    });

    expect(generateMock).not.toHaveBeenCalled();
    expect(result.ai_calls).toBe(0);
    expect(result.ai_status).toBe('library_matched');
    expect(result.library_recommended.length).toBeGreaterThanOrEqual(3);
    for (const r of result.library_recommended) {
      expect(r.pantry_match.pantryMatchRatio).toBeGreaterThanOrEqual(0.7);
    }
    expect(result.recipes.some((r) => r.title.toLowerCase().includes('peanut'))).toBe(
      false,
    );
  });

  it('calls AI when < 3 library recipes match >= 70% or mode=ai_more, computes DB macros, filters allergens, and submits AI recipes for review', async () => {
    const context: RecipeEngineContext = {
      userId: 'user-1',
      todayIso: '2026-12-16',
      timezone: 'UTC',
      diet: 'vegetarian',
      allergies: ['peanuts'],
      cuisines: ['Indian'],
      remainingKcal: 850,
      remainingProteinG: 50,
      pantryItems: eightPantryItems,
      savedAndCuratedRecipes: curatedSample,
      favoriteRecipeIds: new Set(),
    };

    const mockAiData: AiRecipeSuggestResponse = {
      recipes: [
        {
          title: 'AI Spinach Paneer Skillet',
          description: 'Quick pan-seared paneer with spinach and tomato.',
          cuisine: 'Indian',
          servings: 2,
          prep_min: 5,
          cook_min: 10,
          difficulty: 'easy',
          ingredients: [
            { name: 'Paneer', quantity: 200, unit: 'g', optional: false },
            { name: 'Spinach', quantity: 150, unit: 'g', optional: false },
            { name: 'Tomato', quantity: 1, unit: 'piece', optional: false },
            { name: 'Olive oil', quantity: 1, unit: 'tbsp', optional: false },
          ],
          steps: [
            { n: 1, text: 'Sauté tomato and spinach.', timer_seconds: 180 },
            { n: 2, text: 'Add paneer and warm through.', timer_seconds: 120 },
          ],
          tags: ['dinner', 'high_protein'],
        },
        {
          title: 'Peanut Paneer Bowl',
          description: 'Paneer tossed with roasted peanuts.',
          cuisine: 'Indian',
          servings: 2,
          prep_min: 5,
          cook_min: 5,
          difficulty: 'easy',
          ingredients: [
            { name: 'Paneer', quantity: 200, unit: 'g', optional: false },
            { name: 'Peanuts', quantity: 40, unit: 'g', optional: false },
          ],
          steps: [{ n: 1, text: 'Toss together.', timer_seconds: null }],
          tags: ['lunch'],
        },
      ],
    };

    const generateMock = vi.fn().mockResolvedValue({
      data: mockAiData,
      latencyMs: 320,
    });
    const persistMock = vi.fn().mockResolvedValue(undefined);

    const result = await runRecipeSuggestionEngine({
      context,
      request: { high_protein: false, mode: 'ai_more', refresh: false },
      lookupDeps,
      generateRecipesJson: generateMock,
      persistAiRecipes: persistMock,
    });

    expect(generateMock).toHaveBeenCalledTimes(1);
    expect(result.ai_status).toBe('ok');
    expect(result.ai_generated).toHaveLength(1);
    expect(result.ai_generated[0]?.title).toBe('AI Spinach Paneer Skillet');
    expect(result.ai_generated[0]?.review_status).toBe('pending_review');
    expect(result.ai_generated[0]?.verified).toBe(false);
    expect(persistMock).toHaveBeenCalledTimes(1);

    const titles = result.recipes.map((r) => r.title.toLowerCase());
    expect(titles.some((t) => t.includes('peanut'))).toBe(false);

    const aiSkillet = result.ai_generated[0];
    expect(aiSkillet?.kcal_per_serving).toBeCloseTo(356.7, 0);
    expect(aiSkillet?.protein_per_serving).toBeCloseTo(20.9, 0);
  });

  it('falls back gracefully to curated and saved recipes when AI quota is reached', async () => {
    const context: RecipeEngineContext = {
      userId: 'user-1',
      todayIso: '2026-12-16',
      timezone: 'UTC',
      diet: 'vegan',
      allergies: [],
      cuisines: [],
      remainingKcal: 600,
      remainingProteinG: 40,
      pantryItems: [eightPantryItems[3]!],
      savedAndCuratedRecipes: curatedSample,
      favoriteRecipeIds: new Set(),
    };

    const generateMock = vi.fn();

    const result = await runRecipeSuggestionEngine({
      context,
      request: { high_protein: false, mode: 'auto', refresh: false },
      lookupDeps,
      checkQuota: async () => ({ allowed: false }),
      generateRecipesJson: generateMock,
    });

    expect(generateMock).not.toHaveBeenCalled();
    expect(result.ai_status).toBe('quota');
    expect(result.ai_error_code).toBe('AI_QUOTA');
    expect(result.fallback_used).toBe(true);
    expect(result.other_library.length).toBeGreaterThanOrEqual(3);
    for (const r of result.recipes) {
      expect(
        r.ingredients.some((i) =>
          ['paneer', 'chicken', 'salmon', 'egg', 'eggs', 'milk', 'yogurt'].some((kw) =>
            i.name.toLowerCase().includes(kw),
          ),
        ),
      ).toBe(false);
    }
  });
});
