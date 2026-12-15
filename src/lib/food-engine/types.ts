import type { FoodSourceEnum } from '@/types';

export interface ParsedFoodSegment {
  /** Original raw segment text before normalization */
  raw: string;
  /** Parsed numeric quantity (defaults to 1) */
  quantity: number;
  /** Canonical unit key (e.g. g, ml, piece, slice, bowl, cup, tbsp, tsp, serving) */
  unit: string;
  /** Normalized food phrase without quantity/unit */
  phrase: string;
  /** Whether the user explicitly wrote a unit (vs inferred 'piece' or default 'serving') */
  explicitUnit: boolean;
  /** Whether a numeric quantity was explicitly specified */
  explicitQuantity: boolean;
  /** Heuristic parser confidence in 0..1 */
  parseConfidence: number;
  /** Optional preparation style extracted by parser (e.g. fried, boiled) */
  preparation?: string | null;
}

export interface FoodUnitEntry {
  food_id: string;
  unit: string;
  grams: number;
}

export interface FoodCandidate {
  id: string;
  name: string;
  brand: string | null;
  cuisine: string | null;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number;
  is_liquid: boolean;
  default_serving_g: number;
  default_serving_label: string;
  source: FoodSourceEnum;
  verified: boolean;
  /** Optional AI confidence in 0..1 when source === 'ai' */
  confidence?: number | null;
  /** Optional DB search score (0..1) */
  score?: number;
  /** Optional aliases for pure-unit matching */
  aliases?: string[];
  /** Optional per-food household units */
  units?: { unit: string; grams: number }[];
}

export interface ResolvedAlternative {
  food_id: string;
  name: string;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number;
  is_liquid: boolean;
  default_serving_g: number;
  default_serving_label: string;
  verified: boolean;
  available_units: AvailableUnitOption[];
}

export interface AvailableUnitOption {
  unit: string;
  grams: number;
  assumed?: boolean;
}

export interface UnitLookupResult {
  gramsPerUnit: number;
  totalGrams: number;
  unit: string;
  assumed: boolean;
  assumptionNote: string | null;
  availableUnits: AvailableUnitOption[];
}

export interface ResolvedItem {
  input: string;
  food_id: string | null;
  name: string;
  quantity: number;
  unit: string;
  grams: number;
  grams_per_unit: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number;
  source: 'db' | 'ai' | 'manual';
  match_confidence: number;
  needs_confirmation: boolean;
  unmatched: boolean;
  unit_assumed: boolean;
  low_confidence?: boolean;
  food_verified?: boolean;
  alternatives: ResolvedAlternative[];
  available_units: AvailableUnitOption[];
  assumptions: string[];
}

export interface ResolvedMealTotals {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export type AiResolutionStatus = 'ok' | 'quota' | 'unavailable';

export interface ResolvedMeal {
  items: ResolvedItem[];
  totals: ResolvedMealTotals;
  ai_calls: number;
  ai_status?: AiResolutionStatus;
  ai_error_code?: 'AI_QUOTA' | 'AI_UNAVAILABLE';
  ai_message?: string;
}
