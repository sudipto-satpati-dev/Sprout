import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PreferencesForm } from '@/features/profile/components/preferences-form';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Units & theme',
};

export default async function PreferencesSettingsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  return <PreferencesForm profile={profile} />;
}
