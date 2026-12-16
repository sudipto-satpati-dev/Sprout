import { z } from 'zod';
import { ALLOWED_PARSE_UNITS } from './constants';

export const aiParsedFoodItemSchema = z.object({
  phrase: z.string().trim().min(1).max(160),
  quantity: z.number().finite().positive().max(10000),
  unit: z.enum(ALLOWED_PARSE_UNITS),
  preparation: z.string().trim().min(1).max(80).nullable(),
});

export const aiFoodParseResponseSchema = z.object({
  items: z.array(aiParsedFoodItemSchema).max(25),
});

export const aiFoodEstimateItemSchema = z.object({
  phrase: z.string().trim().min(1).max(160),
  canonical_name: z.string().trim().min(1).max(160),
  cuisine: z.string().trim().min(1).max(80).nullable().optional().default(null),
  is_liquid: z.boolean(),
  kcal_100: z.number().finite().min(0).max(950),
  protein_100: z.number().finite().min(0).max(100),
  carbs_100: z.number().finite().min(0).max(100),
  fat_100: z.number().finite().min(0).max(100),
  fiber_100: z.number().finite().min(0).max(100),
  serving_grams: z.number().finite().positive().max(2000),
  serving_label: z.string().trim().min(1).max(80),
  confidence: z.number().finite().min(0).max(1),
});

export const aiFoodEstimateResponseSchema = z.object({
  items: z.array(aiFoodEstimateItemSchema).max(25),
});

export type AiParsedFoodItem = z.infer<typeof aiParsedFoodItemSchema>;
export type AiFoodParseResponse = z.infer<typeof aiFoodParseResponseSchema>;
export type AiFoodEstimateItem = z.infer<typeof aiFoodEstimateItemSchema>;
export type AiFoodEstimateResponse = z.infer<typeof aiFoodEstimateResponseSchema>;

export interface AiEstimateRequestItem {
  phrase: string;
  preparation: string | null;
  unit_hint: string | null;
}

export type AiFeatureName =
  'food_resolve' | 'food_parse' | 'food_estimate' | 'recipes' | 'insights';

export type AiUsageStatus = 'ok' | 'error' | 'quota' | 'cache_hit';

export const RECIPE_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export const RECIPE_MEAL_FILTERS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;

export const aiRecipeIngredientSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.number().finite().positive().max(10000),
  unit: z.string().trim().min(1).max(32),
  optional: z.boolean().optional().default(false),
});

export const aiRecipeStepSchema = z.object({
  n: z.number().int().positive().max(40),
  text: z.string().trim().min(1).max(600),
  timer_seconds: z
    .number()
    .int()
    .positive()
    .max(7200)
    .nullable()
    .optional()
    .default(null),
});

export const aiRecipeItemSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(400).optional().default(''),
  cuisine: z.string().trim().max(80).nullable().optional().default(null),
  servings: z.number().int().min(1).max(12).default(2),
  prep_min: z.number().int().min(0).max(240).default(10),
  cook_min: z.number().int().min(0).max(240).default(15),
  difficulty: z.enum(RECIPE_DIFFICULTIES).default('easy'),
  ingredients: z.array(aiRecipeIngredientSchema).min(1).max(25),
  steps: z.array(aiRecipeStepSchema).min(1).max(25),
  tags: z.array(z.string().trim().max(40)).max(12).optional().default([]),
});

export const aiRecipeSuggestResponseSchema = z.object({
  recipes: z.array(aiRecipeItemSchema).min(1).max(6),
});

export const recipeSuggestRequestSchema = z.object({
  pantry_ids: z.array(z.string().uuid()).max(100).optional(),
  meal_type: z.enum(RECIPE_MEAL_FILTERS).nullable().optional(),
  max_minutes: z.number().int().min(5).max(180).nullable().optional(),
  skill: z.enum(RECIPE_DIFFICULTIES).nullable().optional(),
  cuisines: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
  high_protein: z.boolean().optional().default(false),
  mode: z.enum(['auto', 'ai_more', 'fallback']).optional().default('auto'),
  avoid_titles: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  refresh: z.boolean().optional().default(false),
});

export type AiRecipeIngredient = z.infer<typeof aiRecipeIngredientSchema>;
export type AiRecipeStep = z.infer<typeof aiRecipeStepSchema>;
export type AiRecipeItem = z.infer<typeof aiRecipeItemSchema>;
export type AiRecipeSuggestResponse = z.infer<typeof aiRecipeSuggestResponseSchema>;
export type RecipeSuggestRequest = z.infer<typeof recipeSuggestRequestSchema>;

export const WEEKLY_FOCUS_METRICS = [
  'workouts',
  'water_days',
  'habit_completion',
  'logging_days',
  'home_meals',
  'steps',
  'sleep_days',
] as const;

export const aiWeeklyInsightsResponseSchema = z.object({
  insights: z.array(z.string().trim().min(8).max(220)).min(2).max(4),
  focus_title: z.string().trim().min(4).max(120),
  focus_metric: z.enum(WEEKLY_FOCUS_METRICS),
  focus_target: z.number().int().min(1).max(100000),
});

export const weeklyInsightsRequestSchema = z.object({
  week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD week_start.'),
  refresh: z.boolean().optional().default(false),
});

export type AiWeeklyInsightsResponse = z.infer<typeof aiWeeklyInsightsResponseSchema>;
export type WeeklyInsightsRequest = z.infer<typeof weeklyInsightsRequestSchema>;
