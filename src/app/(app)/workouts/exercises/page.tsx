import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { ExerciseLibraryView } from '@/features/workouts/components/exercise-library-view';
import { getWorkoutsOverviewServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Exercises',
};

export default async function ExerciseLibraryPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const initialData = await getWorkoutsOverviewServer(profile.id, todayIso);

  return (
    <ExerciseLibraryView
      userId={profile.id}
      todayIso={todayIso}
      initialData={initialData}
    />
  );
}
