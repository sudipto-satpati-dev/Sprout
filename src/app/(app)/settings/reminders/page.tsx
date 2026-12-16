import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RemindersSettingsView } from '@/features/notifications/components/reminders-settings-view';
import { getReminderSettingsServer } from '@/features/notifications/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Reminders',
};

export default async function RemindersSettingsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const settings = await getReminderSettingsServer(profile.id);

  return <RemindersSettingsView userId={profile.id} initialSettings={settings} />;
}
