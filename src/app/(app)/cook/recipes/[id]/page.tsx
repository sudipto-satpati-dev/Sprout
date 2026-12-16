import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RecipeDetailView } from '@/features/cook/components/recipe-detail-view';
import {
  getCookOverviewServer,
  getRecipeDetailServer,
} from '@/features/cook/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Recipe detail',
};

interface RecipeDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function RecipeDetailPage({ params }: RecipeDetailPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;
  const todayIso = getUserLocalDate(profile.timezone);

  const [detail, overview] = await Promise.all([
    getRecipeDetailServer(profile, id, todayIso),
    getCookOverviewServer(profile, todayIso),
  ]);

  return (
    <RecipeDetailView
      userId={profile.id}
      todayIso={todayIso}
      recipeId={id}
      hideCalories={Boolean(profile.hide_calories)}
      initialRecipe={detail.recipe}
      initialOverview={overview}
    />
  );
}
