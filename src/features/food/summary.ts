import type { Food, FoodSearchResult, FoodSourceEnum } from '@/types';

export interface FoodSummary {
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
  score?: number;
}

export function toFoodSummary(food: Food | FoodSearchResult): FoodSummary {
  return {
    id: food.id,
    name: food.name,
    brand: food.brand,
    cuisine: food.cuisine,
    kcal_100: Number(food.kcal_100),
    protein_100: Number(food.protein_100),
    carbs_100: Number(food.carbs_100),
    fat_100: Number(food.fat_100),
    fiber_100: Number(food.fiber_100),
    is_liquid: Boolean(food.is_liquid),
    default_serving_g: Number(food.default_serving_g),
    default_serving_label: food.default_serving_label,
    source: food.source,
    verified: food.verified,
    score: 'score' in food ? food.score : undefined,
  };
}
