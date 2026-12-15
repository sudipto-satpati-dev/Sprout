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
