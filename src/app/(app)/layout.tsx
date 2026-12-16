import type { ReactNode } from 'react';
import { AppShell } from '@/components/shared/app-shell';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await getCurrentProfile();

  const userContext = profile
    ? {
        userId: profile.id,
        username: profile.username,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url,
        role: profile.role,
        todayIso: getUserLocalDate(profile.timezone),
        unitSystem: (profile.unit_system === 'imperial' ? 'imperial' : 'metric') as
          'metric' | 'imperial',
        waterTargetMl: profile.water_target_ml ?? 2500,
        startWeightKg:
          profile.start_weight_kg !== null ? Number(profile.start_weight_kg) : null,
      }
    : null;

  return <AppShell userContext={userContext}>{children}</AppShell>;
}
