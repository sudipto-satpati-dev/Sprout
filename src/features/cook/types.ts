import type {
  CookingCategory,
  HomeCookingStats,
  PantryExpiryStatus,
  PantryMatchSummary,
  RecipeIngredientEntry,
  RecipeScoreBreakdown,
  RecipeStepEntry,
} from '@/lib/nutrition';
import type { DietEnum } from '@/types';

export interface PantryItemView {
  id: string;
  user_id: string;
  food_id: string | null;
  name: string;
  quantity: number | null;
  unit: string;
  grams: number | null;
  category: CookingCategory;
  expires_on: string | null;
  expiry_status: PantryExpiryStatus;
  is_staple: boolean;
  updated_at: string;
}

export interface RecipeView {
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
  has_unmatched_ingredients?: boolean;
}

export interface ShoppingItemView {
  id: string;
  user_id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  category: CookingCategory;
  recipe_id: string | null;
  recipe_title: string | null;
  is_checked: boolean;
  created_at: string;
}

export interface CookOverviewData {
  pantryItems: PantryItemView[];
  recipes: RecipeView[];
  favoriteRecipeIds: string[];
  shoppingItems: ShoppingItemView[];
  homeCookingStats: HomeCookingStats;
  remainingKcal: number | null;
  remainingProteinG: number | null;
  eatingOutAvgCost: number | null;
  diet: DietEnum | null;
  allergies: string[];
  cuisines: string[];
}
