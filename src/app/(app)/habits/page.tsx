import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { HabitsView } from '@/features/habits/components/habits-view';
import { getHabitsOverviewServer } from '@/features/habits/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Habits',
};

export default async function HabitsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const initialData = await getHabitsOverviewServer(profile.id, todayIso);

  return (
    <HabitsView
      userId={profile.id}
      todayIso={todayIso}
      timezone={profile.timezone}
      goal={profile.goal ?? 'maintain'}
      initialData={initialData}
    />
  );
}
