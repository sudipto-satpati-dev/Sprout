import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/shared/empty-state';
import { GroupSharingView } from '@/features/groups/components/group-sharing-view';
import { getGroupSharingServer } from '@/features/groups/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Group Sharing Settings',
};

interface GroupSharingPageProps {
  params: Promise<{ id: string }>;
}

export default async function GroupSharingPage({
  params,
}: GroupSharingPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;
  const data = await getGroupSharingServer(id, profile.id);

  if (!data) {
    return (
      <div className="space-y-4 py-4">
        <EmptyState
          title="Group not accessible"
          description="Join this group first to configure what you share with members."
          imageSrc="/empty-states/groups-and-friends.png"
          imageAlt="Group not found"
        />
        <div className="flex justify-center">
          <Link
            href="/groups"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            Back to groups
          </Link>
        </div>
      </div>
    );
  }

  return (
    <GroupSharingView
      groupId={data.groupId}
      groupName={data.groupName}
      userId={profile.id}
      initialSettings={data.shareSettings}
    />
  );
}
