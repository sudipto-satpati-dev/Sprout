import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CookModeView } from '@/features/cook/components/cook-mode-view';
import {
  getCookOverviewServer,
  getRecipeDetailServer,
} from '@/features/cook/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cook mode',
};

interface CookModePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ servings?: string }>;
}

export default async function CookModePage({
  params,
  searchParams,
}: CookModePageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const initialServings = Math.max(1, Math.min(12, Number(query.servings) || 2));
  const todayIso = getUserLocalDate(profile.timezone);

  const [detail, overview] = await Promise.all([
    getRecipeDetailServer(profile, id, todayIso),
    getCookOverviewServer(profile, todayIso),
  ]);

  return (
    <CookModeView
      userId={profile.id}
      todayIso={todayIso}
      recipeId={id}
      initialServings={initialServings}
      hideCalories={Boolean(profile.hide_calories)}
      initialRecipe={detail.recipe}
      initialOverview={overview}
    />
  );
}
