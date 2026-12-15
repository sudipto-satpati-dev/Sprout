import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { WorkoutHistoryView } from '@/features/workouts/components/workout-history-view';
import { getWorkoutsOverviewServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Workout history',
};

export default async function WorkoutHistoryPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const unitSystem = profile.unit_system === 'imperial' ? 'imperial' : 'metric';
  const initialData = await getWorkoutsOverviewServer(profile.id, todayIso);

  return (
    <WorkoutHistoryView
      userId={profile.id}
      todayIso={todayIso}
      unitSystem={unitSystem}
      initialData={initialData}
    />
  );
}
