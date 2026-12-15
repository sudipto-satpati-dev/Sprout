import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FoodAddView } from '@/features/food/components/food-add-view';
import { MEAL_TYPES } from '@/features/food/log-schemas';
import { getDiaryDayServer } from '@/features/food/server-log-queries';
import { getStarterFoods, getUserFavoriteFoodIds } from '@/features/food/server-queries';
import { toFoodSummary } from '@/features/food/summary';
import { getCurrentProfile } from '@/features/profile/queries';
import {
  getDefaultMealForTimezone,
  getUserLocalDate,
  isValidIsoDate,
} from '@/lib/nutrition';
import type { MealEnum } from '@/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Add food',
};

interface FoodAddPageProps {
  searchParams: Promise<{
    meal?: string | string[];
    date?: string | string[];
  }>;
}

export default async function FoodAddPage(props: FoodAddPageProps) {
  const [profile, searchParams] = await Promise.all([
    getCurrentProfile(),
    props.searchParams,
  ]);

  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const rawDate = Array.isArray(searchParams.date)
    ? searchParams.date[0]
    : searchParams.date;
  const logDate = rawDate && isValidIsoDate(rawDate) ? rawDate : todayIso;

  const rawMeal = Array.isArray(searchParams.meal)
    ? searchParams.meal[0]
    : searchParams.meal;
  const initialMeal: MealEnum =
    rawMeal && (MEAL_TYPES as readonly string[]).includes(rawMeal)
      ? (rawMeal as MealEnum)
      : getDefaultMealForTimezone(profile.timezone);

  const [starterRows, favoriteIds, diary] = await Promise.all([
    getStarterFoods(16),
    getUserFavoriteFoodIds(),
    getDiaryDayServer(profile.id, logDate),
  ]);

  return (
    <FoodAddView
      userId={profile.id}
      hideCalories={Boolean(profile.hide_calories)}
      starterFoods={starterRows.map(toFoodSummary)}
      initialFavoriteIds={favoriteIds}
      initialMeal={initialMeal}
      logDate={logDate}
      existingMealLogIds={{
        breakfast: diary.meals.breakfast.primaryMealLogId,
        lunch: diary.meals.lunch.primaryMealLogId,
        dinner: diary.meals.dinner.primaryMealLogId,
        snack: diary.meals.snack.primaryMealLogId,
      }}
    />
  );
}
