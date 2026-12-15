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
    };

export interface CachedOfflineFood extends FoodSummary {
  units: { unit: string; grams: number }[];
}
