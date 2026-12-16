import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentProfile } from '@/features/profile/queries';
import { WeeklyReviewView } from '@/features/review/components/weekly-review-view';
import { loadWeeklyReviewSnapshotServer } from '@/lib/ai/insights-ai';
import { getUserLocalDate, getWeekDates } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';
import type { UnitSystem } from '@/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Weekly Review',
};

export default async function WeeklyReviewPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const supabase = await createClient();
  const todayIso = getUserLocalDate(profile.timezone);
  const currentWeekStart = getWeekDates(todayIso)[0] ?? todayIso;

  const [initialReview, membershipsRes] = await Promise.all([
    loadWeeklyReviewSnapshotServer({
      supabase,
      userId: profile.id,
      weekStart: currentWeekStart,
    }),
    supabase
      .from('group_members')
      .select('group_id, groups(id, name)')
      .eq('user_id', profile.id),
  ]);

  const groups = (membershipsRes.data ?? [])
    .map((m) => m.groups as unknown as { id: string; name: string } | null)
    .filter((g): g is { id: string; name: string } => Boolean(g?.id && g?.name));

  return (
    <WeeklyReviewView
      userId={profile.id}
      currentWeekStart={currentWeekStart}
      initialReview={initialReview}
      unitSystem={
        (profile.unit_system === 'imperial' ? 'imperial' : 'metric') as UnitSystem
      }
      hideCalories={Boolean(profile.hide_calories)}
      groups={groups}
    />
  );
}
