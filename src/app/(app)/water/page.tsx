import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getWaterDayServer } from '@/features/food/server-log-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { WaterTrackerView } from '@/features/today/components/water-tracker-view';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Water',
};

export default async function WaterPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const waterTargetMl = profile.water_target_ml ?? 2500;
  const initialWater = await getWaterDayServer(profile.id, todayIso, waterTargetMl);

  return (
    <WaterTrackerView
      userId={profile.id}
      todayIso={todayIso}
      waterTargetMl={waterTargetMl}
      unitSystem={profile.unit_system === 'imperial' ? 'imperial' : 'metric'}
      initialWater={initialWater}
    />
  );
}
