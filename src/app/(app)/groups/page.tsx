import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { GroupsHomeView } from '@/features/groups/components/groups-home-view';
import { getGroupsHomeServer } from '@/features/groups/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Friends & Groups',
};

export default async function GroupsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const todayIso = getUserLocalDate(profile.timezone);
  const initialData = await getGroupsHomeServer(profile.id, todayIso);

  return (
    <GroupsHomeView
      userId={profile.id}
      todayIso={todayIso}
      initialData={initialData}
    />
  );
}
