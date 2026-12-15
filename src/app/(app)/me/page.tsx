import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MeProfileHub } from '@/features/profile/components/me-profile-hub';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Me',
};

export default async function MePage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect('/login');
  }

  return <MeProfileHub profile={profile} />;
}
