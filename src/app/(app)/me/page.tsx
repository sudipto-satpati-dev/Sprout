import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getHabitsOverviewServer } from '@/features/habits/server-queries';
import { MeProfileHub } from '@/features/profile/components/me-profile-hub';
import { getCurrentProfile } from '@/features/profile/queries';
import { getWorkoutsCountThisMonthServer } from '@/features/workouts/server-queries';
import { computeOverallHabitStreak, getUserLocalDate } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';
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
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const supabase = await createClient();

  const [habitsOverview, workoutsThisMonth, homeMealsRes] = await Promise.all([
    getHabitsOverviewServer(profile.id, todayIso),
    getWorkoutsCountThisMonthServer(profile.id, todayIso),
    supabase
      .from('meal_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', profile.id)
      .eq('is_home_cooked', true)
      .gte('log_date', monthStartIso)
      .lte('log_date', todayIso),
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
      homeMealsThisMonth={homeMealsRes.count ?? 0}
    />
  );
}
