import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { ExerciseProgressView } from '@/features/workouts/components/exercise-progress-view';
import { getExerciseProgressServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Exercise progress',
};

interface ExerciseProgressPageProps {
  params: Promise<{ id: string }>;
}

export default async function ExerciseProgressPage({
  params,
}: ExerciseProgressPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;
  const todayIso = getUserLocalDate(profile.timezone);
  const unitSystem = profile.unit_system === 'imperial' ? 'imperial' : 'metric';
  const initialData = await getExerciseProgressServer(profile.id, id);

  return (
    <ExerciseProgressView
      userId={profile.id}
      exerciseId={id}
      todayIso={todayIso}
      unitSystem={unitSystem}
      initialData={initialData}
    />
  );
}
