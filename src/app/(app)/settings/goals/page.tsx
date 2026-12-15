import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { GoalsTargetsForm } from '@/features/profile/components/goals-targets-form';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Goals & targets',
};

export default async function GoalsSettingsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  return <GoalsTargetsForm profile={profile} />;
}
