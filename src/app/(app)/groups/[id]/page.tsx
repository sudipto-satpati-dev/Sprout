import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/shared/empty-state';
import { GroupDetailView } from '@/features/groups/components/group-detail-view';
import { getGroupDetailServer } from '@/features/groups/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { getUserLocalDate } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Group',
};

interface GroupDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function GroupDetailPage({ params }: GroupDetailPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;
  const todayIso = getUserLocalDate(profile.timezone);
  const initialData = await getGroupDetailServer(id, profile.id, todayIso);

  if (!initialData) {
    return (
      <div className="space-y-4 py-4">
        <EmptyState
          title="Group not accessible"
          description="This group may have been deleted, or you are not a member."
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
    <GroupDetailView
      groupId={id}
      userId={profile.id}
      todayIso={todayIso}
      initialData={initialData}
    />
  );
}
