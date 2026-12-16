import { ArrowLeft, ChevronRight, Lock } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { GroupIconBadge } from '@/features/groups/components/group-avatar';
import { normalizeGroupIcon } from '@/features/groups/normalizers';
import { getUserGroupSharingListServer } from '@/features/groups/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';
import { SHARE_SETTING_KEYS } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy & Sharing',
};

export default async function SettingsSharingPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const groupSharing = await getUserGroupSharingListServer(profile.id);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to settings"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h2 className="text-lg font-bold text-foreground">
            Privacy &amp; sharing
          </h2>
          <p className="text-xs text-muted-foreground">
            Choose what each group can see
          </p>
        </div>
      </div>

      <Card className="flex items-start gap-3 bg-muted/50 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
          <Lock className="h-4 w-4" />
        </div>
        <p className="text-xs text-muted-foreground">
          By default, habits, workouts, water, streaks, and home cooking are
          shared in groups, while calories, weight, and progress photos stay
          strictly private.
        </p>
      </Card>

      {groupSharing.length === 0 ? (
        <Card className="space-y-3 p-5 text-center">
          <Image
            src="/empty-states/groups-and-friends.png"
            alt="No groups joined yet"
            width={112}
            height={112}
            className="mx-auto h-24 w-24 object-contain"
          />
          <p className="text-sm font-semibold text-foreground">
            You haven&apos;t joined any groups yet
          </p>
          <p className="text-xs text-muted-foreground">
            Create or join a group to customize what members can see.
          </p>
          <Link
            href="/groups"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            Go to Groups &amp; Friends
          </Link>
        </Card>
      ) : (
        <Card className="divide-y divide-border/60 overflow-hidden p-0">
          {groupSharing.map((g) => {
            const sharedCount = SHARE_SETTING_KEYS.filter(
              (k) => g.shareSettings[k],
            ).length;
            return (
              <Link
                key={g.groupId}
                href={`/groups/${g.groupId}/sharing`}
                className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <GroupIconBadge icon={normalizeGroupIcon(g.icon)} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {g.groupName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Sharing {sharedCount} of {SHARE_SETTING_KEYS.length} categories
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              </Link>
            );
          })}
        </Card>
      )}
    </div>
  );
}
