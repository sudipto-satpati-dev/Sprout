import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { HabitDetailView } from '@/features/habits/components/habit-detail-view';
import { getHabitDetailServer } from '@/features/habits/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Habit Detail',
};

interface HabitDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function HabitDetailPage({ params }: HabitDetailPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;
  const todayIso = getUserLocalDate(profile.timezone);
  const { habit, logs, protectedDates } = await getHabitDetailServer(
    profile.id,
    id,
    todayIso,
  );

  if (!habit) {
    notFound();
  }

  return (
    <HabitDetailView
      userId={profile.id}
      todayIso={todayIso}
      timezone={profile.timezone}
      initialHabit={habit}
      initialLogs={logs}
      protectedDates={protectedDates}
    />
  );
}
