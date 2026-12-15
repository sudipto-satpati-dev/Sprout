import type { Database, Tables, TablesInsert, TablesUpdate } from './database';

export type Profile = Tables<'profiles'>;
export type ProfileUpdate = TablesUpdate<'profiles'>;
export type PublicProfile = Tables<'public_profiles'>;

export type Food = Tables<'foods'>;
export type FoodInsert = TablesInsert<'foods'>;
export type FoodUpdate = TablesUpdate<'foods'>;
export type FoodAlias = Tables<'food_aliases'>;
export type FoodUnit = Tables<'food_units'>;
export type GenericUnit = Tables<'generic_units'>;
export type FoodFavorite = Tables<'food_favorites'>;
export type FoodReport = Tables<'food_reports'>;

export type SexEnum = Database['public']['Enums']['sex_t'];
export type GoalEnum = Database['public']['Enums']['goal_t'];
export type ActivityEnum = Database['public']['Enums']['activity_t'];
export type DietEnum = Database['public']['Enums']['diet_t'];
export type FoodSourceEnum = Database['public']['Enums']['food_source_t'];
export type UnitSystem = 'metric' | 'imperial';
export type ThemePreference = 'light' | 'dark' | 'system';

export type FoodSearchResult = {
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
  score: number;
};

export type { Database };
