import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCheckinsOverviewServer } from '@/features/checkins/server-queries';
import { getCookOverviewServer } from '@/features/cook/server-queries';
import {
  getDiaryDayServer,
  getWaterDayServer,
  getWeightSummaryServer,
} from '@/features/food/server-log-queries';
import { getHabitsOverviewServer } from '@/features/habits/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { TodayDashboardView } from '@/features/today/components/today-dashboard-view';
import { getWorkoutsOverviewServer } from '@/features/workouts/server-queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Today',
};

export default async function TodayPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const waterTargetMl = profile.water_target_ml ?? 2500;
  const greetingName = profile.display_name?.trim() || `@${profile.username}`;
  const unitSystem = profile.unit_system === 'imperial' ? 'imperial' : 'metric';
  const fallbackWeightKg =
    profile.start_weight_kg !== null ? Number(profile.start_weight_kg) : null;

  const [
    initialDiary,
    initialWater,
    initialWeight,
    initialHabits,
    initialCheckins,
    initialWorkouts,
    initialCook,
  ] = await Promise.all([
    getDiaryDayServer(profile.id, todayIso),
    getWaterDayServer(profile.id, todayIso, waterTargetMl),
    getWeightSummaryServer(profile.id, todayIso),
    getHabitsOverviewServer(profile.id, todayIso),
    getCheckinsOverviewServer(profile.id, todayIso),
    getWorkoutsOverviewServer(profile.id, todayIso, fallbackWeightKg),
    getCookOverviewServer(profile, todayIso),
  ]);

  return (
    <TodayDashboardView
      userId={profile.id}
      greetingName={greetingName}
      timezone={profile.timezone}
      todayIso={todayIso}
      unitSystem={unitSystem}
      hideCalories={Boolean(profile.hide_calories)}
      targets={{
        kcal: profile.calorie_target ?? 2000,
        protein: profile.protein_target_g ?? 120,
        carbs: profile.carb_target_g ?? 220,
        fat: profile.fat_target_g ?? 65,
        waterMl: waterTargetMl,
      }}
      fallbackStartWeightKg={fallbackWeightKg}
      initialDiary={initialDiary}
      initialWater={initialWater}
      initialWeight={initialWeight}
      initialHabits={initialHabits}
      initialCheckins={initialCheckins}
      initialWorkouts={initialWorkouts}
      initialCook={initialCook}
    />
  );
}
