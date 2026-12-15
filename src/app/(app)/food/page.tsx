import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FoodDiaryView } from '@/features/food/components/food-diary-view';
import { getDiaryDayServer } from '@/features/food/server-log-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate, isValidIsoDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Food',
};

interface FoodPageProps {
  searchParams: Promise<{ date?: string | string[] }>;
}

export default async function FoodPage(props: FoodPageProps) {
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
  const initialDate = rawDate && isValidIsoDate(rawDate) ? rawDate : todayIso;

  const initialDiary = await getDiaryDayServer(profile.id, initialDate);

  return (
    <FoodDiaryView
      userId={profile.id}
      todayIso={todayIso}
      initialDate={initialDate}
      initialDiary={initialDiary}
      targets={{
        kcal: profile.calorie_target ?? 2000,
        protein: profile.protein_target_g ?? 120,
        carbs: profile.carb_target_g ?? 220,
        fat: profile.fat_target_g ?? 65,
      }}
      hideCalories={Boolean(profile.hide_calories)}
    />
  );
}
