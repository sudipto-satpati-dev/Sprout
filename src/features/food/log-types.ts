import type { ItemSourceEnum, MealEnum, WaterLog, WeightLog } from '@/types';

export interface DiaryItemView {
  id: string;
  meal_log_id: string;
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

export interface DiaryMealGroup {
  meal: MealEnum;
  mealLogIds: string[];
  primaryMealLogId: string | null;
  isHomeCooked: boolean;
  items: DiaryItemView[];
  totals: {
    kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
}

export interface DiaryDayData {
  logDate: string;
  meals: Record<MealEnum, DiaryMealGroup>;
  totals: {
    kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  weeklyHomeCooked: {
    homeMeals: number;
    totalMeals: number;
  };
}

export interface WaterDayData {
  logDate: string;
  totalMl: number;
  logs: WaterLog[];
  weeklyTotals: { date: string; totalMl: number }[];
  streakDays: number;
}

export interface WeightSummaryData {
  latest: WeightLog | null;
  previousWeek: WeightLog | null;
  history: WeightLog[];
}

export function createEmptyDiaryDay(logDate: string): DiaryDayData {
  const makeMeal = (meal: MealEnum): DiaryMealGroup => ({
    meal,
    mealLogIds: [],
    primaryMealLogId: null,
    isHomeCooked: true,
    items: [],
    totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
  });

  return {
    logDate,
    meals: {
      breakfast: makeMeal('breakfast'),
      lunch: makeMeal('lunch'),
      dinner: makeMeal('dinner'),
      snack: makeMeal('snack'),
    },
    totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
    weeklyHomeCooked: { homeMeals: 0, totalMeals: 0 },
  };
}
