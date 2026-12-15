import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { ActiveWorkoutView } from '@/features/workouts/components/active-workout-view';
import { getWorkoutsOverviewServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Active workout',
};

interface ActiveWorkoutPageProps {
  searchParams: Promise<{ template?: string; fresh?: string }>;
}

export default async function ActiveWorkoutPage({
  searchParams,
}: ActiveWorkoutPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const params = await searchParams;
  const todayIso = getUserLocalDate(profile.timezone);
  const unitSystem = profile.unit_system === 'imperial' ? 'imperial' : 'metric';
  const fallbackWeight =
    profile.start_weight_kg !== null ? Number(profile.start_weight_kg) : null;

  const initialData = await getWorkoutsOverviewServer(
    profile.id,
    todayIso,
    fallbackWeight,
  );

  return (
    <ActiveWorkoutView
      userId={profile.id}
      todayIso={todayIso}
      unitSystem={unitSystem}
      templateIdParam={params.template ?? null}
      freshParam={params.fresh === '1'}
      fallbackBodyWeightKg={fallbackWeight}
      initialData={initialData}
    />
  );
}
