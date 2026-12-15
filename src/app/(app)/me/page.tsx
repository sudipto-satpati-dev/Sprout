import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getHabitsOverviewServer } from '@/features/habits/server-queries';
import { MeProfileHub } from '@/features/profile/components/me-profile-hub';
import { getCurrentProfile } from '@/features/profile/queries';
import { getWorkoutsCountThisMonthServer } from '@/features/workouts/server-queries';
import { computeOverallHabitStreak, getUserLocalDate } from '@/lib/nutrition';
import type { HabitLog } from '@/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Me',
};

export default async function MePage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const [habitsOverview, workoutsThisMonth] = await Promise.all([
    getHabitsOverviewServer(profile.id, todayIso),
    getWorkoutsCountThisMonthServer(profile.id, todayIso),
  ]);
  const logsByHabitId = new Map<string, HabitLog[]>();
  for (const l of habitsOverview.logs) {
    const list = logsByHabitId.get(l.habit_id) ?? [];
    list.push(l);
    logsByHabitId.set(l.habit_id, list);
  }

  const currentStreak = computeOverallHabitStreak(
    habitsOverview.habits,
    logsByHabitId,
    {
      todayIso,
      timezone: profile.timezone,
      protectedDates: new Set(habitsOverview.protectedDates),
    },
  );

  return (
    <MeProfileHub
      profile={profile}
      currentStreak={currentStreak}
      workoutsThisMonth={workoutsThisMonth}
    />
  );
}
