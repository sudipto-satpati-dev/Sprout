'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronRight,
  Flame,
  Loader2,
  PartyPopper,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CreateGroupSheet } from '@/features/groups/components/create-group-sheet';
import {
  GroupIconBadge,
  MemberAvatar,
} from '@/features/groups/components/group-avatar';
import { JoinGroupSheet } from '@/features/groups/components/join-group-sheet';
import {
  getGroupsHomeClient,
  removeFriendshipClient,
  respondFriendRequestClient,
  searchProfilesByUsernameClient,
  sendCheerClient,
  sendFriendRequestClient,
} from '@/features/groups/queries';
import type {
  FriendSummaryItem,
  GroupsHomeData,
} from '@/features/groups/types';
import { getChallengeMetricLabel } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

type HomeTab = 'groups' | 'friends';

interface GroupsHomeViewProps {
  userId: string;
  todayIso: string;
  initialData: GroupsHomeData;
}

export function GroupsHomeView({
  userId,
  todayIso,
  initialData,
}: GroupsHomeViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<HomeTab>('groups');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  // Friends search & requests state
  const [usernameInput, setUsernameInput] = useState('');
  const [searchResults, setSearchResults] = useState<
    {
      id: string;
      username: string;
      displayName: string | null;
      avatarUrl: string | null;
    }[]
  >([]);
  const [searching, setSearching] = useState(false);
  const [friendMessage, setFriendMessage] = useState<string | null>(null);
  const [friendError, setFriendError] = useState<string | null>(null);
  const [busyFriendId, setBusyFriendId] = useState<string | null>(null);
  const [cheeredFriendIds, setCheeredFriendIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [showRequestsList, setShowRequestsList] = useState(false);
  const [pendingCancelFriendship, setPendingCancelFriendship] = useState<{
    id: string;
    username: string;
  } | null>(null);

  const { data, isError, refetch } = useQuery({
    queryKey: ['groups-home', userId, todayIso],
    queryFn: () => getGroupsHomeClient(userId, todayIso),
    initialData,
    staleTime: 30_000,
  });

  const groups = data.groups;
  const friends = data.friends;

  const incomingRequests = useMemo(
    () => friends.filter((f) => f.status === 'pending' && f.direction === 'incoming'),
    [friends],
  );
  const outgoingRequests = useMemo(
    () => friends.filter((f) => f.status === 'pending' && f.direction === 'outgoing'),
    [friends],
  );
  const acceptedFriends = useMemo(
    () => friends.filter((f) => f.status === 'accepted'),
    [friends],
  );

  const existingFriendIds = useMemo(
    () => new Set(friends.map((f) => f.friendId)),
    [friends],
  );

  useEffect(() => {
    const trimmed = usernameInput.trim().replace(/^@/, '');
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await searchProfilesByUsernameClient(userId, trimmed);
        if (!cancelled) {
          setSearchResults(results);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [usernameInput, userId]);

  async function refreshHome() {
    await queryClient.invalidateQueries({ queryKey: ['groups-home', userId] });
  }

  async function handleAddByUsernameSubmit(e: FormEvent) {
    e.preventDefault();
    setFriendError(null);
    setFriendMessage(null);
    const trimmed = usernameInput.trim();
    if (!trimmed) return;

    setBusyFriendId('submit');
    try {
      await sendFriendRequestClient(userId, { username: trimmed });
      setFriendMessage(`Friend request sent to @${trimmed.replace(/^@/, '').toLowerCase()}.`);
      setUsernameInput('');
      setSearchResults([]);
      await refreshHome();
    } catch (err) {
      setFriendError(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusyFriendId(null);
    }
  }

  async function handleSendRequestToUser(targetUserId: string, username: string) {
    setFriendError(null);
    setFriendMessage(null);
    setBusyFriendId(targetUserId);
    try {
      await sendFriendRequestClient(userId, { userId: targetUserId });
      setFriendMessage(`Friend request sent to @${username}.`);
      setUsernameInput('');
      setSearchResults([]);
      await refreshHome();
    } catch (err) {
      setFriendError(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusyFriendId(null);
    }
  }

  async function handleRespondRequest(
    friendshipId: string,
    action: 'accept' | 'decline',
  ) {
    setFriendError(null);
    setBusyFriendId(friendshipId);
    try {
      await respondFriendRequestClient(friendshipId, action);
      await refreshHome();
    } catch (err) {
      setFriendError(
        err instanceof Error ? err.message : 'Could not update request.',
      );
    } finally {
      setBusyFriendId(null);
    }
  }

  async function handleCheerFriend(friend: FriendSummaryItem) {
    setFriendError(null);
    setBusyFriendId(friend.friendId);
    try {
      await sendCheerClient(userId, {
        groupId: null,
        toUserId: friend.friendId,
        eventType: 'friend_cheer',
        eventRef: null,
        emoji: '🎉',
        message: 'Keep going!',
      });
      setCheeredFriendIds((prev) => new Set(prev).add(friend.friendId));
      setFriendMessage(
        `Sent a cheer to ${friend.displayName?.trim() || `@${friend.username}`}!`,
      );
    } catch (err) {
      setFriendError(err instanceof Error ? err.message : 'Could not send cheer.');
    } finally {
      setBusyFriendId(null);
    }
  }

  async function handleRemoveFriendship(friendshipId: string) {
    setFriendError(null);
    setBusyFriendId(friendshipId);
    try {
      await removeFriendshipClient(friendshipId);
      await refreshHome();
    } catch (err) {
      setFriendError(err instanceof Error ? err.message : 'Could not remove.');
    } finally {
      setBusyFriendId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header row with quick actions */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Friends &amp; groups
          </h2>
          <p className="text-xs text-muted-foreground">
            Stay accountable while keeping private metrics yours
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            activeTab === 'groups' ? setCreateOpen(true) : setShowRequestsList((v) => !v)
          }
          aria-label="Create group"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text transition-all hover:bg-emerald/20 active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={2} />
        </button>
      </div>

      {/* Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Friends and groups tabs"
        className="flex items-center gap-1 rounded-full bg-card p-1.5 shadow-[0_4px_16px_rgba(16,24,40,0.05)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'groups'}
          onClick={() => setActiveTab('groups')}
          className={cn(
            'flex h-11 flex-1 items-center justify-center rounded-full text-sm font-semibold transition-all active:scale-95',
            activeTab === 'groups'
              ? 'bg-emerald text-[#042f1f] shadow-sm dark:text-[#042f1f]'
              : 'text-muted-foreground hover:bg-muted/60',
          )}
        >
          Groups
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'friends'}
          onClick={() => setActiveTab('friends')}
          className={cn(
            'flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all active:scale-95',
            activeTab === 'friends'
              ? 'bg-emerald text-[#042f1f] shadow-sm dark:text-[#042f1f]'
              : 'text-muted-foreground hover:bg-muted/60',
          )}
        >
          <span>Friends</span>
          {incomingRequests.length > 0 ? (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-coral px-1.5 text-[11px] font-bold text-white">
              {incomingRequests.length}
            </span>
          ) : null}
        </button>
      </div>

      {isError ? (
        <Card className="space-y-3 p-5 text-center">
          <p className="text-sm font-medium text-foreground">
            Could not load groups right now.
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => refetch()}
            className="min-h-[44px] rounded-full"
          >
            Try again
          </Button>
        </Card>
      ) : null}

      {activeTab === 'groups' ? (
        <section aria-label="Your groups" className="space-y-3.5">
          {groups.length === 0 ? (
            <EmptyState
              title="No groups yet"
              description="Start a small accountability circle with friends or join one with an invite code."
              imageSrc="/empty-states/groups-and-friends.png"
              imageAlt="Friends cheering together"
            />
          ) : (
            <div className="space-y-3">
              {groups.map((group) => {
                const challenge = group.activeChallenge;
                const challengePct = challenge
                  ? Math.min(
                      100,
                      Math.round((challenge.groupTotal / Math.max(1, challenge.target)) * 100),
                    )
                  : null;
                const challengeUnit = challenge
                  ? getChallengeMetricLabel(challenge.metric).unitPlural
                  : '';
                const overflowCount = Math.max(
                  0,
                  group.memberCount - group.membersPreview.length,
                );

                return (
                  <Link
                    key={group.id}
                    href={`/groups/${group.id}`}
                    className="block"
                  >
                    <Card className="space-y-4 p-4 transition-all hover:border-emerald/40 active:scale-[0.99]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <GroupIconBadge icon={group.icon} />
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-semibold text-foreground">
                              {group.name}
                            </h3>
                            <p className="mt-0.5 text-sm text-muted-foreground">
                              {group.memberCount}{' '}
                              {group.memberCount === 1 ? 'member' : 'members'}
                            </p>
                          </div>
                        </div>

                        {group.myRank !== null ? (
                          <span className="inline-flex shrink-0 items-center rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-brand-text whitespace-nowrap">
                            You&apos;re #{group.myRank}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center -space-x-2.5">
                          {group.membersPreview.map((member) => (
                            <MemberAvatar
                              key={member.userId}
                              displayName={member.displayName}
                              username={member.username}
                              avatarUrl={member.avatarUrl}
                              size="sm"
                              className="ring-2 ring-card"
                            />
                          ))}
                          {overflowCount > 0 ? (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground ring-2 ring-card">
                              +{overflowCount}
                            </div>
                          ) : null}
                        </div>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                      </div>

                      {challenge && challengePct !== null ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate text-muted-foreground">
                              {challenge.title}: {Math.round(challenge.groupTotal)} /{' '}
                              {challenge.target} {challengeUnit}
                            </span>
                            <span className="font-semibold text-brand-text tabular-nums">
                              {challengePct}%
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-emerald transition-all duration-500"
                              style={{ width: `${challengePct}%` }}
                            />
                          </div>
                        </div>
                      ) : null}
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Action Buttons Row */}
          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="min-h-[52px] flex-1 rounded-full"
            >
              <Users className="h-4 w-4" />
              <span>Create group</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setJoinOpen(true)}
              className="min-h-[52px] flex-1 rounded-full"
            >
              <span>Join with code</span>
            </Button>
          </div>
        </section>
      ) : (
        <section aria-label="Friends" className="space-y-4">
          {/* Add by username */}
          <form onSubmit={handleAddByUsernameSubmit} className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Add by username"
                  value={usernameInput}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setUsernameInput(nextVal);
                    if (nextVal.trim().replace(/^@/, '').length < 2) {
                      setSearchResults([]);
                    }
                  }}
                  placeholder="Add by @username"
                  className="pl-10"
                />
              </div>
              <Button
                type="submit"
                disabled={busyFriendId === 'submit' || usernameInput.trim().length < 3}
                className="min-h-[48px] shrink-0 rounded-full px-4"
              >
                {busyFriendId === 'submit' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                <span>Add</span>
              </Button>
            </div>

            {searching ? (
              <p className="px-1 text-xs text-muted-foreground">Searching...</p>
            ) : searchResults.length > 0 ? (
              <Card className="divide-y divide-border/60 overflow-hidden p-0">
                {searchResults.map((user) => {
                  const alreadyConnected = existingFriendIds.has(user.id);
                  const display = user.displayName?.trim() || `@${user.username}`;
                  return (
                    <div
                      key={user.id}
                      className="flex min-h-[56px] items-center justify-between gap-3 px-3.5 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <MemberAvatar
                          displayName={user.displayName}
                          username={user.username}
                          avatarUrl={user.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {display}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            @{user.username}
                          </p>
                        </div>
                      </div>
                      {alreadyConnected ? (
                        <Badge variant="outline">Connected</Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busyFriendId === user.id}
                          onClick={() => handleSendRequestToUser(user.id, user.username)}
                          className="min-h-[44px] rounded-full px-3.5"
                        >
                          {busyFriendId === user.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            'Send request'
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </Card>
            ) : null}
          </form>

          {friendMessage ? (
            <p className="rounded-[14px] bg-primary-soft px-3.5 py-2 text-xs font-medium text-brand-text">
              {friendMessage}
            </p>
          ) : null}
          {friendError ? (
            <p
              role="alert"
              className="rounded-[14px] bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive"
            >
              {friendError}
            </p>
          ) : null}

          {/* Pending Requests Banner & List */}
          {incomingRequests.length > 0 ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowRequestsList((prev) => !prev)}
                className="flex min-h-[52px] w-full items-center justify-between rounded-[20px] bg-coral/15 px-4 py-3 text-left transition-all hover:bg-coral/20 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-coral text-xs font-bold text-white">
                    {incomingRequests.length}
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {incomingRequests.length} pending{' '}
                    {incomingRequests.length === 1 ? 'request' : 'requests'}
                  </span>
                </div>
                <ChevronRight
                  className={cn(
                    'h-5 w-5 text-muted-foreground transition-transform',
                    showRequestsList && 'rotate-90',
                  )}
                />
              </button>

              {showRequestsList ? (
                <Card className="divide-y divide-border/60 p-0 overflow-hidden">
                  {incomingRequests.map((req) => {
                    const name = req.displayName?.trim() || `@${req.username}`;
                    return (
                      <div
                        key={req.friendshipId}
                        className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <MemberAvatar
                            displayName={req.displayName}
                            username={req.username}
                            avatarUrl={req.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              @{req.username}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            aria-label={`Accept friend request from ${name}`}
                            disabled={busyFriendId === req.friendshipId}
                            onClick={() =>
                              handleRespondRequest(req.friendshipId, 'accept')
                            }
                            className="min-h-[44px] rounded-full px-3"
                          >
                            <Check className="h-4 w-4" />
                            <span>Accept</span>
                          </Button>
                          <button
                            type="button"
                            aria-label={`Decline friend request from ${name}`}
                            disabled={busyFriendId === req.friendshipId}
                            onClick={() =>
                              handleRespondRequest(req.friendshipId, 'decline')
                            }
                            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </Card>
              ) : null}
            </div>
          ) : null}

          {/* Accepted Friends Card */}
          {acceptedFriends.length === 0 ? (
            <EmptyState
              title="No friends connected yet"
              description="Search by @username above or create a group and share an invite code."
              imageSrc="/empty-states/groups-and-friends.png"
              imageAlt="Friends cheering together"
            />
          ) : (
            <Card className="divide-y divide-border/60 p-4">
              {acceptedFriends.map((friend) => {
                const name = friend.displayName?.trim() || `@${friend.username}`;
                const cheered = cheeredFriendIds.has(friend.friendId);

                return (
                  <div
                    key={friend.friendshipId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MemberAvatar
                        displayName={friend.displayName}
                        username={friend.username}
                        avatarUrl={friend.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-foreground">
                          {name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          <span>@{friend.username}</span>
                          {friend.streak !== null ? (
                            <span className="inline-flex items-center gap-0.5 font-medium text-macro-carbs">
                              <Flame className="h-3.5 w-3.5 fill-current" />
                              {friend.streak}d streak
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant={cheered ? 'default' : 'secondary'}
                      disabled={busyFriendId === friend.friendId}
                      onClick={() => handleCheerFriend(friend)}
                      className="min-h-[44px] shrink-0 rounded-full px-4"
                    >
                      {cheered ? (
                        <Sparkles className="h-4 w-4" />
                      ) : (
                        <PartyPopper className="h-4 w-4" />
                      )}
                      <span>{cheered ? 'Cheered!' : 'Cheer'}</span>
                    </Button>
                  </div>
                );
              })}
            </Card>
          )}

          {outgoingRequests.length > 0 ? (
            <div className="space-y-2">
              <p className="px-1 text-xs font-semibold text-muted-foreground">
                Sent requests ({outgoingRequests.length})
              </p>
              <Card className="divide-y divide-border/60 p-0 overflow-hidden">
                {outgoingRequests.map((req) => (
                  <div
                    key={req.friendshipId}
                    className="flex min-h-[52px] items-center justify-between px-4 py-2"
                  >
                    <span className="text-sm text-foreground">
                      @{req.username}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingCancelFriendship({
                          id: req.friendshipId,
                          username: req.username,
                        })
                      }
                      disabled={busyFriendId === req.friendshipId}
                      className="min-h-[44px] px-3 text-xs font-semibold text-muted-foreground hover:text-destructive disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </Card>
            </div>
          ) : null}
        </section>
      )}

      <CreateGroupSheet
        open={createOpen}
        userId={userId}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          void refreshHome();
        }}
      />

      <JoinGroupSheet
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoined={(groupId) => {
          setJoinOpen(false);
          void refreshHome();
          router.push(`/groups/${groupId}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingCancelFriendship)}
        title={`Cancel request to @${pendingCancelFriendship?.username ?? 'user'}?`}
        description="You can send a new friend request anytime."
        confirmLabel="Cancel request"
        loadingLabel="Cancelling..."
        loading={Boolean(
          pendingCancelFriendship &&
            busyFriendId === pendingCancelFriendship.id,
        )}
        onConfirm={async () => {
          if (!pendingCancelFriendship) return;
          const id = pendingCancelFriendship.id;
          setPendingCancelFriendship(null);
          await handleRemoveFriendship(id);
        }}
        onClose={() => setPendingCancelFriendship(null)}
      />
    </div>
  );
}
