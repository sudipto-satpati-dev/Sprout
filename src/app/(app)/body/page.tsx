import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { BodyHubView } from '@/features/body/components/body-hub-view';
import { getBodyDataServer } from '@/features/body/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Weight & Body',
};

interface BodyPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function BodyPage({ searchParams }: BodyPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const params = await searchParams;
  const tabParam = params.tab;
  const initialTab =
    tabParam === 'measurements' || tabParam === 'photos' ? tabParam : 'weight';

  const todayIso = getUserLocalDate(profile.timezone);
  const unitSystem = profile.unit_system === 'imperial' ? 'imperial' : 'metric';
  const initialData = await getBodyDataServer(profile.id);

  return (
    <BodyHubView
      userId={profile.id}
      todayIso={todayIso}
      unitSystem={unitSystem}
      startWeightKg={
        profile.start_weight_kg !== null ? Number(profile.start_weight_kg) : null
      }
      targetWeightKg={
        profile.target_weight_kg !== null ? Number(profile.target_weight_kg) : null
      }
      heightCm={profile.height_cm !== null ? Number(profile.height_cm) : null}
      goal={profile.goal ?? null}
      initialTab={initialTab}
      initialData={initialData}
    />
  );
}
