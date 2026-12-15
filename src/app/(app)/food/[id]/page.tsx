import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { FoodDetailView } from '@/features/food/components/food-detail-view';
import { getFoodDetailById } from '@/features/food/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getDefaultMealForTimezone, getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Food details',
};

const uuidSchema = z.string().uuid();

interface FoodDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function FoodDetailPage(props: FoodDetailPageProps) {
  const [{ id }, profile] = await Promise.all([props.params, getCurrentProfile()]);

  if (!profile) {
    redirect('/login');
  }

  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const detail = await getFoodDetailById(id);
  if (!detail) {
    notFound();
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const defaultMeal = getDefaultMealForTimezone(profile.timezone);

  return (
    <FoodDetailView
      userId={profile.id}
      hideCalories={Boolean(profile.hide_calories)}
      todayIso={todayIso}
      defaultMeal={defaultMeal}
      food={detail.food}
      units={detail.units}
      aliases={detail.aliases}
      genericUnits={detail.genericUnits}
      initialFavorite={detail.isFavorite}
      isOwner={detail.isOwner}
      initialSubmittedForApproval={detail.submittedForApproval}
    />
  );
}
