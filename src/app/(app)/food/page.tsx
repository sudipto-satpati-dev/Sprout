import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FoodSearchView } from '@/features/food/components/food-search-view';
import { getStarterFoods, getUserFavoriteFoodIds } from '@/features/food/server-queries';
import { toFoodSummary } from '@/features/food/summary';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Food',
};

export default async function FoodPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const [starterRows, favoriteIds] = await Promise.all([
    getStarterFoods(16),
    getUserFavoriteFoodIds(),
  ]);

  const starterFoods = starterRows.map(toFoodSummary);

  return (
    <FoodSearchView
      userId={profile.id}
      hideCalories={Boolean(profile.hide_calories)}
      starterFoods={starterFoods}
      initialFavoriteIds={favoriteIds}
    />
  );
}
