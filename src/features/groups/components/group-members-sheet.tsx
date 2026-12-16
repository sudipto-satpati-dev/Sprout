'use client';

import {
  Check,
  Copy,
  Loader2,
  LogOut,
  Share2,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MemberAvatar } from '@/features/groups/components/group-avatar';
import {
  deleteGroupClient,
  leaveGroupClient,
  removeGroupMemberClient,
} from '@/features/groups/queries';
import type { GroupSummaryMember } from '@/features/groups/types';
import { copyTextToClipboard } from '@/lib/utils/clipboard';
import type { GroupRoleEnum } from '@/types';

interface GroupMembersSheetProps {
  open: boolean;
  groupId: string;
  groupName: string;
  inviteCode: string;
  currentUserId: string;
  myRole: GroupRoleEnum;
  members: GroupSummaryMember[];
  onClose: () => void;
  onMembersChanged: () => void;
  onLeftOrDeleted: () => void;
}

export function GroupMembersSheet({
  open,
  groupId,
  groupName,
  inviteCode,
  currentUserId,
  myRole,
  members,
  onClose,
  onMembersChanged,
  onLeftOrDeleted,
}: GroupMembersSheetProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shareFallbackUrl, setShareFallbackUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [pendingRemoveMember, setPendingRemoveMember] =
    useState<GroupSummaryMember | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const canManage = myRole === 'owner' || myRole === 'admin';

  async function handleCopy() {
    const ok = await copyTextToClipboard(inviteCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setShareFallbackUrl(inviteCode);
    }
  }

  async function handleShare() {
    const shareUrl = `${window.location.origin}/groups/join?code=${encodeURIComponent(inviteCode)}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Join ${groupName} on Sprout`,
          text: `Use invite code ${inviteCode} to join ${groupName} on Sprout!`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fallback to copy
      }
    }

    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setLinkCopied(true);
      setShareFallbackUrl(null);
      setTimeout(() => setLinkCopied(false), 2000);
    } else {
      setShareFallbackUrl(shareUrl);
    }
  }

  async function handleRemoveMember(targetUserId: string) {
    setError(null);
    setBusyId(targetUserId);
    try {
      await removeGroupMemberClient(groupId, targetUserId);
      onMembersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove member.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleLeaveGroup() {
    setError(null);
    setBusyId('leave');
    try {
      await leaveGroupClient(groupId, currentUserId);
      onLeftOrDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not leave group.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteGroup() {
    setError(null);
    setBusyId('delete');
    try {
      await deleteGroupClient(groupId);
      onLeftOrDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete group.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <BottomSheetBackdrop onClose={onClose} ariaLabel="Invite and members">
      <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto safe-bottom">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Invite &amp; members
            </h2>
            <p className="text-xs text-muted-foreground">{groupName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite and members sheet"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Invite code & link */}
        <div className="space-y-2.5 rounded-[16px] bg-primary-soft p-3.5">
          <p className="text-xs font-semibold text-brand-text">Invite code</p>
          <div className="flex items-center justify-between rounded-[14px] border border-border bg-card px-3.5 py-2">
            <span className="font-mono text-lg font-semibold tracking-widest text-foreground">
              {inviteCode}
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleCopy}
              className="min-h-[44px] rounded-full px-3"
            >
              {copiedCode ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy</span>
                </>
              )}
            </Button>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={handleShare}
            className="min-h-[44px] w-full rounded-full"
          >
            {linkCopied ? (
              <>
                <Check className="h-4 w-4" />
                <span>Link copied!</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" />
                <span>Share invite link</span>
              </>
            )}
          </Button>
          {shareFallbackUrl ? (
            <Input
              readOnly
              aria-label="Invite link"
              value={shareFallbackUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="text-xs"
            />
          ) : null}
        </div>

        {/* Members list */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">
            Members ({members.length})
          </p>
          <div className="max-h-60 divide-y divide-border/60 overflow-y-auto rounded-[16px] border border-border/70 bg-card">
            {members.map((member) => {
              const isMe = member.userId === currentUserId;
              const name = member.displayName?.trim() || `@${member.username}`;
              const removable =
                canManage && !isMe && member.role !== 'owner';

              return (
                <div
                  key={member.userId}
                  className="flex min-h-[56px] items-center justify-between gap-3 px-3.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MemberAvatar
                      displayName={member.displayName}
                      username={member.username}
                      avatarUrl={member.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {name}
                        {isMe ? ' (You)' : ''}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{member.username}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {member.role !== 'member' ? (
                      <Badge variant="default" className="capitalize">
                        {member.role}
                      </Badge>
                    ) : null}
                    {removable ? (
                      <button
                        type="button"
                        aria-label={`Remove ${name} from group`}
                        disabled={busyId === member.userId}
                        onClick={() => setPendingRemoveMember(member)}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                      >
                        {busyId === member.userId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <UserMinus className="h-4 w-4" />
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        {/* Leave / Delete group */}
        {myRole === 'owner' ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmDelete(true)}
            className="min-h-[44px] w-full rounded-full text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete group</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={busyId === 'leave'}
            onClick={() => setConfirmLeave(true)}
            className="min-h-[44px] w-full rounded-full text-destructive hover:bg-destructive/10"
          >
            {busyId === 'leave' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            <span>Leave group</span>
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${groupName}"?`}
        description="This permanently deletes the group, challenges, and reactions for all members."
        confirmLabel="Delete group"
        loadingLabel="Deleting..."
        loading={busyId === 'delete'}
        onConfirm={async () => {
          await handleDeleteGroup();
          setConfirmDelete(false);
        }}
        onClose={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={confirmLeave}
        title={`Leave "${groupName}"?`}
        description="You will be removed from this group's leaderboard, challenges, and feed."
        confirmLabel="Leave group"
        loadingLabel="Leaving..."
        icon="logout"
        loading={busyId === 'leave'}
        onConfirm={async () => {
          await handleLeaveGroup();
          setConfirmLeave(false);
        }}
        onClose={() => setConfirmLeave(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingRemoveMember)}
        title={`Remove ${
          pendingRemoveMember?.displayName?.trim() ||
          `@${pendingRemoveMember?.username ?? 'member'}`
        }?`}
        description={`They will no longer see "${groupName}" or appear on its leaderboard.`}
        confirmLabel="Remove member"
        loadingLabel="Removing..."
        loading={Boolean(
          pendingRemoveMember && busyId === pendingRemoveMember.userId,
        )}
        onConfirm={async () => {
          if (!pendingRemoveMember) return;
          const uid = pendingRemoveMember.userId;
          setPendingRemoveMember(null);
          await handleRemoveMember(uid);
        }}
        onClose={() => setPendingRemoveMember(null)}
      />
    </BottomSheetBackdrop>
  );
}
