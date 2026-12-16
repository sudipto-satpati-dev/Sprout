import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CookHubView } from '@/features/cook/components/cook-hub-view';
import { getCookOverviewServer } from '@/features/cook/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pantry',
};

export default async function PantryPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const initialData = await getCookOverviewServer(profile, todayIso);

  return (
    <CookHubView
      userId={profile.id}
      todayIso={todayIso}
      hideCalories={Boolean(profile.hide_calories)}
      initialTab="pantry"
      initialData={initialData}
    />
  );
}
