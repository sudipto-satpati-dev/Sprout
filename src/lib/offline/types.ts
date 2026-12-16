import type { FoodSummary } from '@/features/food/summary';
import type { HabitStatusEnum, ItemSourceEnum, MealEnum } from '@/types';

export interface OfflineMealItemPayload {
  id: string;
  food_id: string | null;
  name: string;
  quantity: number;
  unit: string;
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  source: ItemSourceEnum;
  match_confidence: number | null;
}

export type QueuedMutation =
  | {
      id: string;
      userId: string;
      kind: 'add_meal';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        mealLogId: string;
        logDate: string;
        meal: MealEnum;
        isHomeCooked: boolean;
        recipeId?: string | null;
        items: OfflineMealItemPayload[];
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'update_meal_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
        quantity: number;
        unit: string;
        grams: number;
        kcal: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
        fiber_g: number;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_meal_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'toggle_home_cooked';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        logDate: string;
        meal: MealEnum;
        isHomeCooked: boolean;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'add_water';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
        logDate: string;
        amountMl: number;
        createdAt: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_water';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_weight';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
        logDate: string;
        weightKg: number;
        note: string | null;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_body_measurement';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
        logDate: string;
        waistCm: number | null;
        chestCm: number | null;
        hipsCm: number | null;
        armCm: number | null;
        thighCm: number | null;
        bodyFatPct: number | null;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_body_measurement';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_habit_log';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
        habitId: string;
        logDate: string;
        value: number;
        status: HabitStatusEnum;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_habit_log';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        habitId: string;
        logDate: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_daily_checkin';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        id: string;
        logDate: string;
        sleepHours: number | null;
        bedTime: string | null;
        wakeTime: string | null;
        mood: number | null;
        energy: number | null;
        stress: number | null;
        steps: number | null;
        note: string | null;
        isRestDay: boolean;
        isSickDay: boolean;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'save_workout_session';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        sessionId: string;
        templateId: string | null;
        name: string;
        logDate: string;
        startedAt: string;
        endedAt: string;
        notes: string | null;
        estKcalBurned: number | null;
        sets: {
          id: string;
          exercise_id: string;
          exercise_position: number;
          set_index: number;
          reps: number | null;
          weight_kg: number | null;
          duration_sec: number | null;
          distance_m: number | null;
          rpe: number | null;
          is_warmup: boolean;
          is_pr: boolean;
          est_1rm: number | null;
        }[];
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_workout_session';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        sessionId: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_workout_template';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        templateId: string;
        name: string;
        notes: string | null;
        exercises: {
          id: string;
          exercise_id: string;
          position: number;
          target_sets: number;
          target_reps_min: number;
          target_reps_max: number;
          rest_seconds: number;
        }[];
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_workout_template';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        templateId: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'create_custom_exercise';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        exerciseId: string;
        name: string;
        primary_muscle: string;
        secondary_muscles: string[];
        equipment: string | null;
        is_cardio: boolean;
        met: number | null;
        instructions: string | null;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_pantry_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
        food_id: string | null;
        name: string;
        quantity: number | null;
        unit: string;
        grams: number | null;
        category: string | null;
        expires_on: string | null;
        is_staple: boolean;
        updated_at: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_pantry_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'upsert_shopping_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
        name: string;
        quantity: number | null;
        unit: string | null;
        category: string | null;
        recipe_id: string | null;
        is_checked: boolean;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'toggle_shopping_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
        is_checked: boolean;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'delete_shopping_item';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        itemId: string;
      };
    }
  | {
      id: string;
      userId: string;
      kind: 'log_recipe_cook';
      createdAt: string;
      retryCount: number;
      lastError?: string;
      payload: {
        cookId: string;
        recipeId: string | null;
        cookedOn: string;
        servings: number;
        rating: number | null;
      };
    };

export interface CachedOfflineFood extends FoodSummary {
  units: { unit: string; grams: number }[];
}
