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

export type MealLog = Tables<'meal_logs'>;
export type MealLogInsert = TablesInsert<'meal_logs'>;
export type MealLogItem = Tables<'meal_log_items'>;
export type MealLogItemInsert = TablesInsert<'meal_log_items'>;
export type WaterLog = Tables<'water_logs'>;
export type WaterLogInsert = TablesInsert<'water_logs'>;
export type WeightLog = Tables<'weight_logs'>;
export type WeightLogInsert = TablesInsert<'weight_logs'>;
export type DailyNutrition = Tables<'daily_nutrition'>;

export type BodyMeasurement = Tables<'body_measurements'>;
export type BodyMeasurementInsert = TablesInsert<'body_measurements'>;
export type ProgressPhoto = Tables<'progress_photos'>;
export type ProgressPhotoInsert = TablesInsert<'progress_photos'>;
export type DailyCheckin = Tables<'daily_checkins'>;
export type DailyCheckinInsert = TablesInsert<'daily_checkins'>;
export type Habit = Tables<'habits'>;
export type HabitInsert = TablesInsert<'habits'>;
export type HabitLog = Tables<'habit_logs'>;
export type HabitLogInsert = TablesInsert<'habit_logs'>;

export type Exercise = Tables<'exercises'>;
export type ExerciseInsert = TablesInsert<'exercises'>;
export type WorkoutTemplate = Tables<'workout_templates'>;
export type WorkoutTemplateInsert = TablesInsert<'workout_templates'>;
export type WorkoutTemplateExercise = Tables<'workout_template_exercises'>;
export type WorkoutTemplateExerciseInsert = TablesInsert<'workout_template_exercises'>;
export type WorkoutSession = Tables<'workout_sessions'>;
export type WorkoutSessionInsert = TablesInsert<'workout_sessions'>;
export type WorkoutSet = Tables<'workout_sets'>;
export type WorkoutSetInsert = TablesInsert<'workout_sets'>;

export type PantryItem = Tables<'pantry_items'>;
export type PantryItemInsert = TablesInsert<'pantry_items'>;
export type Recipe = Tables<'recipes'>;
export type RecipeInsert = TablesInsert<'recipes'>;
export type RecipeFavorite = Tables<'recipe_favorites'>;
export type RecipeCook = Tables<'recipe_cooks'>;
export type ShoppingItem = Tables<'shopping_items'>;
export type ShoppingItemInsert = TablesInsert<'shopping_items'>;

export type Friendship = Tables<'friendships'>;
export type FriendshipInsert = TablesInsert<'friendships'>;
export type Group = Tables<'groups'>;
export type GroupInsert = TablesInsert<'groups'>;
export type GroupMember = Tables<'group_members'>;
export type GroupMemberInsert = TablesInsert<'group_members'>;
export type Challenge = Tables<'challenges'>;
export type ChallengeInsert = TablesInsert<'challenges'>;
export type ActivityEvent = Tables<'activity_events'>;
export type ActivityEventInsert = TablesInsert<'activity_events'>;
export type Reaction = Tables<'reactions'>;
export type ReactionInsert = TablesInsert<'reactions'>;

export type PushSubscriptionRow = Tables<'push_subscriptions'>;
export type PushSubscriptionInsert = TablesInsert<'push_subscriptions'>;
export type ReminderSetting = Tables<'reminder_settings'>;
export type ReminderSettingInsert = TablesInsert<'reminder_settings'>;
export type NotificationRow = Tables<'notifications'>;
export type NotificationInsert = TablesInsert<'notifications'>;
export type WeeklyReview = Tables<'weekly_reviews'>;
export type WeeklyReviewInsert = TablesInsert<'weekly_reviews'>;

export type SexEnum = Database['public']['Enums']['sex_t'];
export type GoalEnum = Database['public']['Enums']['goal_t'];
export type ActivityEnum = Database['public']['Enums']['activity_t'];
export type DietEnum = Database['public']['Enums']['diet_t'];
export type FoodSourceEnum = Database['public']['Enums']['food_source_t'];
export type ItemSourceEnum = Database['public']['Enums']['item_source_t'];
export type MealEnum = Database['public']['Enums']['meal_t'];
export type HabitStatusEnum = Database['public']['Enums']['habit_status_t'];
export type GroupRoleEnum = Database['public']['Enums']['group_role_t'];
export type AppRoleEnum = Database['public']['Enums']['app_role_t'];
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
