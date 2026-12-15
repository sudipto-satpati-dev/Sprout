import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { WorkoutSummaryView } from '@/features/workouts/components/workout-summary-view';
import { getWorkoutSessionDetailServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Workout summary',
};

interface WorkoutSummaryPageProps {
  params: Promise<{ id: string }>;
}

export default async function WorkoutSummaryPage({
  params,
}: WorkoutSummaryPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;
  const todayIso = getUserLocalDate(profile.timezone);
  const unitSystem = profile.unit_system === 'imperial' ? 'imperial' : 'metric';
  const initialSession = await getWorkoutSessionDetailServer(profile.id, id);

  return (
    <WorkoutSummaryView
      userId={profile.id}
      sessionId={id}
      todayIso={todayIso}
      unitSystem={unitSystem}
      initialSession={initialSession}
    />
  );
}
