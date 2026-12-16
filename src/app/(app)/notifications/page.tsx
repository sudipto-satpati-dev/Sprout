import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NotificationCenterView } from '@/features/notifications/components/notification-center-view';
import { getNotificationsServer } from '@/features/notifications/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Notifications',
};

export default async function NotificationsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const notifications = await getNotificationsServer(profile.id);

  return (
    <NotificationCenterView
      userId={profile.id}
      initialNotifications={notifications}
      todayIso={todayIso}
    />
  );
}
