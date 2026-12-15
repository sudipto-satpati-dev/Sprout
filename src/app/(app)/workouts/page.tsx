import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { WorkoutsHomeView } from '@/features/workouts/components/workouts-home-view';
import { getWorkoutsOverviewServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Workouts',
};

export default async function WorkoutsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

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
    <WorkoutsHomeView
      userId={profile.id}
      todayIso={todayIso}
      unitSystem={unitSystem}
      fallbackBodyWeightKg={fallbackWeight}
      initialData={initialData}
    />
  );
}
