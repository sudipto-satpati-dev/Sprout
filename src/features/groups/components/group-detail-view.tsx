'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Info,
  Loader2,
  Lock,
  Megaphone,
  Plus,
  Send,
  Shield,
  Trash2,
  UserPlus,
  Utensils,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { emitActivityEventClient } from '@/features/groups/activity';
import { CreateChallengeSheet } from '@/features/groups/components/create-challenge-sheet';
import { MemberAvatar } from '@/features/groups/components/group-avatar';
import { GroupMembersSheet } from '@/features/groups/components/group-members-sheet';
import {
  formatFeedHeadline,
  QUICK_CHEER_MESSAGES,
} from '@/features/groups/normalizers';
import {
  deleteChallengeClient,
  getGroupDetailClient,
  sendCheerClient,
  toggleFeedReactionClient,
} from '@/features/groups/queries';
import type { GroupDetailData, LeaderboardEntry } from '@/features/groups/types';
import {
  formatRelativeTimeShort,
  formatWeekCountdown,
  getChallengeMetricLabel,
  LEADERBOARD_SCORING,
} from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

type DetailTab = 'leaderboard' | 'challenges' | 'feed';

interface GroupDetailViewProps {
  groupId: string;
  userId: string;
  todayIso: string;
  initialData: GroupDetailData;
}

export function GroupDetailView({
  groupId,
  userId,
  todayIso,
  initialData,
}: GroupDetailViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<DetailTab>('leaderboard');
  const [membersOpen, setMembersOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [scoringInfoOpen, setScoringInfoOpen] = useState(false);
  const [openCheerEventId, setOpenCheerEventId] = useState<string | null>(null);
  const [customCheerText, setCustomCheerText] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDeleteChallenge, setPendingDeleteChallenge] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const { data, isError, refetch } = useQuery({
    queryKey: ['group-detail', groupId, userId, todayIso],
    queryFn: () => getGroupDetailClient(groupId, userId, todayIso),
    initialData,
    staleTime: 20_000,
  });

  // Live Supabase Realtime updates for group reactions, challenges, membership, and feed events
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`group:${groupId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reactions',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['group-detail', groupId],
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'challenges',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['group-detail', groupId],
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['group-detail', groupId],
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_events',
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['group-detail', groupId],
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [groupId, queryClient]);

  const detail = data ?? initialData;
  const countdownText = useMemo(
    () => formatWeekCountdown(detail.weekEndIso),
    [detail.weekEndIso],
  );

  const topThree = detail.leaderboard.slice(0, 3);
  const featuredChallenge =
    detail.challenges.find((c) => c.endsOn >= todayIso) ??
    detail.challenges[0] ??
    null;

  async function invalidateDetail() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] }),
      queryClient.invalidateQueries({ queryKey: ['groups-home', userId] }),
    ]);
  }

  async function handleToggleReaction(params: {
    eventId: string;
    toUserId: string;
    emoji: string;
    existingReactionId: string | null;
  }) {
    setActionError(null);
    const key = `${params.eventId}:${params.emoji}`;
    setBusyAction(key);
    try {
      await toggleFeedReactionClient(userId, {
        groupId,
        toUserId: params.toUserId,
        eventRef: params.eventId,
        emoji: params.emoji,
        existingReactionId: params.existingReactionId,
      });
      await invalidateDetail();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not update reaction.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendCheer(
    eventId: string,
    toUserId: string,
    message: string,
  ) {
    const trimmed = message.trim();
    if (!trimmed) return;
    setActionError(null);
    setBusyAction(`cheer:${eventId}`);
    try {
      await sendCheerClient(userId, {
        groupId,
        toUserId,
        eventType: 'feed_cheer',
        eventRef: eventId,
        emoji: null,
        message: trimmed,
      });
      setCustomCheerText('');
      setOpenCheerEventId(null);
      await invalidateDetail();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not send cheer.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteChallenge(challengeId: string) {
    setActionError(null);
    setBusyAction(`del-chal:${challengeId}`);
    try {
      await deleteChallengeClient(challengeId);
      setPendingDeleteChallenge(null);
      await invalidateDetail();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not delete challenge.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  function renderPodiumSlot(
    entry: LeaderboardEntry | undefined,
    rank: 1 | 2 | 3,
  ) {
    if (!entry) return <div />;
    const firstName =
      (entry.displayName?.trim() || entry.username).split(/\s+/)[0] ??
      entry.username;

    return (
      <div
        className={cn(
          'flex flex-col items-center text-center',
          rank === 2 && 'mt-5',
          rank === 3 && 'mt-7',
        )}
      >
        {rank === 1 ? (
          <Award className="mb-1 h-6 w-6 text-macro-carbs" strokeWidth={2} />
        ) : null}
        <div className="relative">
          <MemberAvatar
            displayName={entry.displayName}
            username={entry.username}
            avatarUrl={entry.avatarUrl}
            size={rank === 1 ? 'xl' : 'lg'}
            className={cn(
              'ring-2 ring-offset-2 ring-offset-card',
              rank === 1 && 'ring-macro-carbs',
              rank === 2 && 'ring-emerald',
              rank === 3 && 'ring-border',
            )}
          />
          <span
            className={cn(
              'absolute -bottom-1.5 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full text-xs font-bold shadow-sm',
              rank === 1 && 'bg-macro-carbs text-white',
              rank === 2 && 'bg-emerald text-[#042f1f]',
              rank === 3 && 'bg-muted text-foreground',
            )}
          >
            {rank}
          </span>
        </div>
        <p className="mt-2.5 w-full truncate text-sm font-semibold text-foreground">
          {firstName}
        </p>
        <p
          className={cn(
            'text-xs font-semibold tabular-nums',
            rank === 2 ? 'text-brand-text' : 'text-muted-foreground',
          )}
        >
          {Math.round(entry.score)} pts
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Group Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/groups"
            aria-label="Back to groups"
            className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold tracking-tight text-foreground">
              {detail.group.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              {detail.members.length}{' '}
              {detail.members.length === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href={`/groups/${groupId}/sharing`}
            aria-label="What this group can see"
            title="Privacy & sharing settings"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-muted/70 text-foreground transition-colors hover:bg-muted"
          >
            <Shield className="h-4 w-4" />
          </Link>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setMembersOpen(true)}
            className="min-h-[44px] rounded-full px-3.5"
          >
            <UserPlus className="h-4 w-4" />
            <span>Invite</span>
          </Button>
        </div>
      </div>

      {/* 3-Option Segmented Control */}
      <div
        role="tablist"
        aria-label="Group sections"
        className="grid grid-cols-3 gap-1 rounded-full bg-muted/70 p-1"
      >
        {(
          [
            { id: 'leaderboard', label: 'Leaderboard' },
            { id: 'challenges', label: 'Challenges' },
            { id: 'feed', label: 'Feed' },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'h-10 rounded-full text-sm font-semibold transition-all',
                selected
                  ? 'bg-emerald text-[#042f1f] shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {isError ? (
        <Card className="space-y-3 p-5 text-center">
          <p className="text-sm font-medium text-foreground">
            Could not refresh group details.
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => refetch()}
            className="min-h-[44px] rounded-full"
          >
            Retry
          </Button>
        </Card>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="rounded-[14px] bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive"
        >
          {actionError}
        </p>
      ) : null}

      {/* TAB 1: LEADERBOARD */}
      {activeTab === 'leaderboard' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-foreground">This week</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {countdownText}
            </span>
          </div>

          {detail.leaderboard.length > 0 ? (
            <>
              {/* Podium Card */}
              <Card className="p-4">
                <div className="grid grid-cols-3 items-end gap-2 pt-2">
                  {renderPodiumSlot(topThree[1], 2)}
                  {renderPodiumSlot(topThree[0], 1)}
                  {renderPodiumSlot(topThree[2], 3)}
                </div>
              </Card>

              {/* Ranked List */}
              <Card className="space-y-1.5 p-3">
                {detail.leaderboard.map((entry, idx) => {
                  const rank = idx + 1;
                  const isMe = entry.userId === userId;
                  const name =
                    entry.displayName?.trim() || `@${entry.username}`;

                  return (
                    <div
                      key={entry.userId}
                      className={cn(
                        'flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2.5',
                        isMe &&
                          'border border-emerald/40 bg-primary-soft/70',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            'w-5 text-center text-sm font-bold tabular-nums',
                            rank === 1
                              ? 'text-macro-carbs'
                              : isMe
                                ? 'text-brand-text'
                                : 'text-muted-foreground',
                          )}
                        >
                          {rank}
                        </span>
                        <MemberAvatar
                          displayName={entry.displayName}
                          username={entry.username}
                          avatarUrl={entry.avatarUrl}
                          size="md"
                          className={cn(isMe && 'ring-1 ring-emerald')}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {name}
                            </p>
                            {isMe ? (
                              <Badge variant="default" className="px-2 py-0 text-[11px]">
                                You
                              </Badge>
                            ) : null}
                          </div>

                          {/* Render ONLY metrics the member shared (never null/private) */}
                          <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] text-muted-foreground">
                            {entry.workouts !== null ? (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5',
                                  isMe && 'text-brand-text',
                                )}
                                title="Workouts this week"
                              >
                                <Dumbbell className="h-3 w-3" />
                                {entry.workouts}
                              </span>
                            ) : null}
                            {entry.habitPct !== null ? (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5',
                                  isMe && 'text-brand-text',
                                )}
                                title="Habit completion %"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {Math.round(entry.habitPct)}%
                              </span>
                            ) : null}
                            {entry.waterDays !== null ? (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5',
                                  isMe && 'text-brand-text',
                                )}
                                title="Water goal days"
                              >
                                <Droplets className="h-3 w-3" />
                                {entry.waterDays}
                              </span>
                            ) : null}
                            {entry.homeMeals !== null ? (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5',
                                  isMe && 'text-brand-text',
                                )}
                                title="Home-cooked meals"
                              >
                                <Utensils className="h-3 w-3" />
                                {entry.homeMeals}
                              </span>
                            ) : null}
                            {entry.streak !== null ? (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5',
                                  isMe && 'text-brand-text',
                                )}
                                title="Active streak"
                              >
                                <Flame className="h-3 w-3" />
                                {entry.streak}d
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'shrink-0 text-sm font-bold tabular-nums',
                          isMe ? 'text-brand-text' : 'text-foreground',
                        )}
                      >
                        {Math.round(entry.score)} pts
                      </span>
                    </div>
                  );
                })}
              </Card>
            </>
          ) : (
            <EmptyState
              title="No leaderboard entries yet"
              description="Log a workout, habit, or glass of water to appear on this week's board."
              imageSrc="/empty-states/groups-and-friends.png"
              imageAlt="Group leaderboard"
            />
          )}

          {/* How scoring works link */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setScoringInfoOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-brand-text"
            >
              <Info className="h-4 w-4" />
              <span>How scoring works</span>
            </button>
          </div>

          {/* Highlighted Challenge Banner */}
          {featuredChallenge ? (
            <Card
              onClick={() => setActiveTab('challenges')}
              className="cursor-pointer bg-gradient-to-br from-card to-primary-soft/60 p-4 transition-all hover:border-emerald/40"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-brand-text">
                    <Flame className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-foreground">
                      {featuredChallenge.title}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      Small steps count — keep going!
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold text-brand-text tabular-nums">
                  {Math.round(featuredChallenge.myProgress)} of{' '}
                  {featuredChallenge.target}
                </span>
              </div>
              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald transition-all duration-500"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (featuredChallenge.myProgress /
                          Math.max(1, featuredChallenge.target)) *
                          100,
                      ),
                    )}%`,
                  }}
                />
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: CHALLENGES */}
      {activeTab === 'challenges' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Group challenges
              </h3>
              <p className="text-xs text-muted-foreground">
                Only shared categories count toward group totals
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setChallengeOpen(true)}
              className="min-h-[44px] rounded-full px-4"
            >
              <Plus className="h-4 w-4" />
              <span>New</span>
            </Button>
          </div>

          {detail.challenges.length === 0 ? (
            <EmptyState
              title="No active challenges"
              description="Start a friendly weekly challenge like 5 workouts or 10 home-cooked meals."
              imageSrc="/empty-states/groups-and-friends.png"
              imageAlt="Group challenges"
              action={
                <Button
                  type="button"
                  onClick={() => setChallengeOpen(true)}
                  className="min-h-[44px] w-full rounded-full"
                >
                  Start a challenge
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {detail.challenges.map((chal) => {
                const meta = getChallengeMetricLabel(chal.metric);
                const myPct = Math.min(
                  100,
                  Math.round((chal.myProgress / Math.max(1, chal.target)) * 100),
                );
                const canDelete =
                  chal.createdBy === userId || detail.group.myRole === 'owner';

                return (
                  <Card key={chal.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-base font-semibold text-foreground">
                          {chal.title}
                        </h4>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {meta.label} • {chal.startsOn} to {chal.endsOn}
                        </p>
                      </div>
                      {canDelete ? (
                        <button
                          type="button"
                          aria-label={`Delete challenge ${chal.title}`}
                          disabled={busyAction === `del-chal:${chal.id}`}
                          onClick={() => {
                            setActionError(null);
                            setPendingDeleteChallenge({
                              id: chal.id,
                              title: chal.title,
                            });
                          }}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                        >
                          {busyAction === `del-chal:${chal.id}` ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          Your progress: {Math.round(chal.myProgress)} / {chal.target}{' '}
                          {meta.unitPlural}
                        </span>
                        <span className="font-semibold text-brand-text tabular-nums">
                          {myPct}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-emerald transition-all duration-500"
                          style={{ width: `${myPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        Group total: {Math.round(chal.groupTotal)} {meta.unitPlural}
                      </span>
                      <span>
                        {chal.sharingMemberCount} sharing
                      </span>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 3: FEED */}
      {activeTab === 'feed' ? (
        <div className="space-y-3.5">
          {detail.feed.length === 0 ? (
            <EmptyState
              title="Quiet feed so far"
              description="When group members complete workouts, hit PRs, cook home meals, or reach streaks (and allow sharing), moments show up here."
              imageSrc="/empty-states/groups-and-friends.png"
              imageAlt="Group activity feed"
            />
          ) : (
            <div className="space-y-3">
              {detail.feed.map((item) => {
                const headline = formatFeedHeadline(item);
                const cheerOpen = openCheerEventId === item.id;

                return (
                  <Card key={item.id} className="space-y-3 p-4">
                    <div className="flex items-start gap-3">
                      <MemberAvatar
                        displayName={item.displayName}
                        username={item.username}
                        avatarUrl={item.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-semibold text-foreground">
                            {headline.title}
                          </h4>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {headline.highlightBadge ? (
                            <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-brand-text">
                              {headline.highlightBadge}
                            </span>
                          ) : null}
                          <span className="text-xs text-muted-foreground">
                            {headline.subtitle ? `${headline.subtitle} • ` : ''}
                            {formatRelativeTimeShort(item.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Reactions & Cheer Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.reactions.map((rx) => (
                          <button
                            key={rx.emoji}
                            type="button"
                            aria-label={`React with ${rx.emoji}`}
                            aria-pressed={rx.reactedByMe}
                            disabled={busyAction === `${item.id}:${rx.emoji}`}
                            onClick={() =>
                              handleToggleReaction({
                                eventId: item.id,
                                toUserId: item.userId,
                                emoji: rx.emoji,
                                existingReactionId: rx.myReactionId,
                              })
                            }
                            className={cn(
                              'flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-all active:scale-95',
                              rx.reactedByMe
                                ? 'border-emerald/40 bg-primary-soft text-brand-text'
                                : 'border-border bg-muted/60 text-muted-foreground hover:bg-muted',
                            )}
                          >
                            <span>{rx.emoji}</span>
                            <span className="tabular-nums">{rx.count}</span>
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCheerEventId((prev) =>
                            prev === item.id ? null : item.id,
                          )
                        }
                        className={cn(
                          'flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95',
                          cheerOpen
                            ? 'bg-emerald text-[#042f1f]'
                            : 'bg-muted/70 text-muted-foreground hover:bg-muted',
                        )}
                      >
                        <Megaphone className="h-3.5 w-3.5" />
                        <span>Cheer</span>
                      </button>
                    </div>

                    {/* Existing cheer messages */}
                    {item.cheers.length > 0 ? (
                      <div className="space-y-1.5 border-t border-border/50 pt-2">
                        {item.cheers.map((cheer) => (
                          <p
                            key={cheer.id}
                            className="text-xs text-muted-foreground"
                          >
                            <span className="font-semibold text-foreground">
                              {cheer.fromName}:
                            </span>{' '}
                            {cheer.message}
                          </p>
                        ))}
                      </div>
                    ) : null}

                    {/* Quick Cheer Drawer */}
                    {cheerOpen ? (
                      <div className="space-y-2.5 border-t border-border/50 pt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {QUICK_CHEER_MESSAGES.map((msg) => (
                            <button
                              key={msg}
                              type="button"
                              disabled={busyAction === `cheer:${item.id}`}
                              onClick={() =>
                                handleSendCheer(item.id, item.userId, msg)
                              }
                              className="h-9 rounded-full border border-emerald/30 bg-primary-soft px-3 text-xs font-medium text-brand-text transition-colors hover:bg-emerald/20 active:scale-95"
                            >
                              {msg}
                            </button>
                          ))}
                        </div>
                        <form
                          onSubmit={(e: FormEvent) => {
                            e.preventDefault();
                            void handleSendCheer(
                              item.id,
                              item.userId,
                              customCheerText,
                            );
                          }}
                          className="flex gap-2"
                        >
                          <Input
                            value={customCheerText}
                            onChange={(e) => setCustomCheerText(e.target.value)}
                            placeholder="Write a short cheer (max 140 chars)"
                            maxLength={140}
                            className="h-10 text-xs"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            aria-label="Send cheer"
                            disabled={
                              busyAction === `cheer:${item.id}` ||
                              customCheerText.trim().length === 0
                            }
                            className="h-10 rounded-full px-3"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </Button>
                        </form>
                      </div>
                    ) : null}
                  </Card>
                );
              })}
            </div>
          )}

          {/* Bottom Privacy Note */}
          <div className="flex items-center justify-center gap-2 px-2 pt-2 text-muted-foreground">
            <Lock className="h-4 w-4 shrink-0" />
            <p className="text-center text-xs">
              Members only see what each person chooses to share.
            </p>
          </div>
        </div>
      ) : null}

      <GroupMembersSheet
        open={membersOpen}
        groupId={groupId}
        groupName={detail.group.name}
        inviteCode={detail.group.inviteCode}
        currentUserId={userId}
        myRole={detail.group.myRole}
        members={detail.members}
        onClose={() => setMembersOpen(false)}
        onMembersChanged={() => {
          void invalidateDetail();
        }}
        onLeftOrDeleted={() => {
          setMembersOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['groups-home', userId] });
          router.replace('/groups');
          router.refresh();
        }}
      />

      <CreateChallengeSheet
        open={challengeOpen}
        groupId={groupId}
        userId={userId}
        todayIso={todayIso}
        onClose={() => setChallengeOpen(false)}
        onCreated={(title) => {
          void emitActivityEventClient(userId, {
            type: 'challenge_created',
            visibilityKey: 'habits',
            payload: { title },
          });
          void invalidateDetail();
        }}
      />

      {/* Transparent Scoring Info Sheet */}
      {scoringInfoOpen ? (
        <BottomSheetBackdrop
          onClose={() => setScoringInfoOpen(false)}
          ariaLabel="How leaderboard scoring works"
        >
          <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-foreground">
                How scoring works
              </h3>
              <button
                type="button"
                aria-label="Close scoring details"
                onClick={() => setScoringInfoOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground">
              Weekly points reward steady consistency. Only categories you choose
              to share count toward your visible score:
            </p>
            <ul className="space-y-2 rounded-[16px] bg-muted/60 p-4 text-sm text-foreground">
              <li className="flex justify-between">
                <span>Workouts logged</span>
                <span className="font-semibold">
                  {LEADERBOARD_SCORING.workoutPoints} pts each (max{' '}
                  {LEADERBOARD_SCORING.maxWeeklyWorkouts}/wk)
                </span>
              </li>
              <li className="flex justify-between">
                <span>Habit completion</span>
                <span className="font-semibold">
                  {LEADERBOARD_SCORING.habitPctMultiplier} × % (max 50 pts)
                </span>
              </li>
              <li className="flex justify-between">
                <span>Water goal days</span>
                <span className="font-semibold">
                  {LEADERBOARD_SCORING.waterDayPoints} pts/day (max 7)
                </span>
              </li>
              <li className="flex justify-between">
                <span>Meal logging days</span>
                <span className="font-semibold">
                  {LEADERBOARD_SCORING.loggingDayPoints} pts/day (if calories shared)
                </span>
              </li>
              <li className="flex justify-between">
                <span>Home-cooked meals</span>
                <span className="font-semibold">
                  {LEADERBOARD_SCORING.homeMealPoints} pt each (max{' '}
                  {LEADERBOARD_SCORING.maxWeeklyHomeMeals}/wk)
                </span>
              </li>
            </ul>
            <Button
              type="button"
              onClick={() => setScoringInfoOpen(false)}
              className="min-h-[44px] w-full rounded-full"
            >
              Got it
            </Button>
          </div>
        </BottomSheetBackdrop>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDeleteChallenge)}
        title="Delete challenge?"
        description={
          pendingDeleteChallenge
            ? `Remove "${pendingDeleteChallenge.title}" from this group? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete challenge"
        loadingLabel="Deleting..."
        loading={
          Boolean(pendingDeleteChallenge) &&
          busyAction === `del-chal:${pendingDeleteChallenge?.id}`
        }
        error={actionError}
        onConfirm={() => {
          if (pendingDeleteChallenge) {
            void handleDeleteChallenge(pendingDeleteChallenge.id);
          }
        }}
        onClose={() => {
          setActionError(null);
          setPendingDeleteChallenge(null);
        }}
      />
    </div>
  );
}
