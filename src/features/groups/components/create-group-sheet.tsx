'use client';

import {
  Check,
  CheckCircle2,
  Copy,
  Dumbbell,
  Flame,
  Footprints,
  Loader2,
  Share2,
  Sprout,
  Utensils,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createGroupClient } from '@/features/groups/queries';
import {
  createGroupSchema,
  GROUP_ICONS,
  type GroupIcon,
} from '@/features/groups/schemas';
import { copyTextToClipboard } from '@/lib/utils/clipboard';
import { cn } from '@/lib/utils/cn';

const ICON_OPTIONS: { id: GroupIcon; label: string; icon: typeof Footprints }[] = [
  { id: 'run', label: 'Running & cardio', icon: Footprints },
  { id: 'dumbbell', label: 'Strength & gym', icon: Dumbbell },
  { id: 'utensils', label: 'Cooking & nutrition', icon: Utensils },
  { id: 'flame', label: 'Streaks & consistency', icon: Flame },
  { id: 'sprout', label: 'Wellness & habits', icon: Sprout },
];

interface CreateGroupSheetProps {
  open: boolean;
  userId: string;
  onClose: () => void;
  onCreated: (group: { id: string; inviteCode: string; name: string }) => void;
}

export function CreateGroupSheet({
  open,
  userId,
  onClose,
  onCreated,
}: CreateGroupSheetProps) {
  const [icon, setIcon] = useState<GroupIcon>('run');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{
    id: string;
    inviteCode: string;
    name: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shareFallbackUrl, setShareFallbackUrl] = useState<string | null>(null);

  if (!open) return null;

  function resetAndClose() {
    setIcon('run');
    setName('');
    setDescription('');
    setError(null);
    setCreated(null);
    setCopiedCode(false);
    setLinkCopied(false);
    setShareFallbackUrl(null);
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createGroupSchema.safeParse({
      name,
      description,
      icon,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check group details.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createGroupClient(userId, parsed.data);
      setCreated(result);
      onCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyCode() {
    if (!created) return;
    const ok = await copyTextToClipboard(created.inviteCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setShareFallbackUrl(created.inviteCode);
    }
  }

  async function handleShareLink() {
    if (!created) return;
    const shareUrl = `${window.location.origin}/groups/join?code=${encodeURIComponent(created.inviteCode)}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Join ${created.name} on Sprout`,
          text: `Use invite code ${created.inviteCode} to join ${created.name} on Sprout!`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Share failed or unsupported; fall back to copying link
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

  return (
    <BottomSheetBackdrop onClose={resetAndClose} ariaLabel="Create group">
      <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Create group
          </h2>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close create group sheet"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {created ? (
          <div className="space-y-4">
            <div className="space-y-3 rounded-[16px] border border-emerald/30 bg-primary-soft p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-brand-text" />
                  <span className="text-base font-semibold text-foreground">
                    Group created!
                  </span>
                </div>
                <span className="text-xs font-medium text-brand-text">
                  Invite friends
                </span>
              </div>

              <div className="flex items-center justify-between rounded-[14px] border border-border bg-card px-3.5 py-2.5">
                <span
                  data-testid="created-invite-code"
                  className="font-mono text-lg font-semibold tracking-widest text-foreground"
                >
                  {created.inviteCode}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleCopyCode}
                  className="min-h-[44px] rounded-full px-3.5"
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
                onClick={handleShareLink}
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
                    <span>Share link</span>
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

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={resetAndClose}
                className="min-h-[44px] flex-1 rounded-full"
              >
                Done
              </Button>
              <Link
                href={`/groups/${created.id}`}
                onClick={resetAndClose}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-pressed"
              >
                Open group
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground">
                Group icon
              </span>
              <div
                role="radiogroup"
                aria-label="Group icon"
                className="flex items-center justify-between gap-2"
              >
                {ICON_OPTIONS.filter((opt) =>
                  (GROUP_ICONS as readonly string[]).includes(opt.id),
                ).map(({ id, label, icon: Icon }) => {
                  const selected = icon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={label}
                      onClick={() => setIcon(id)}
                      className={cn(
                        'flex h-12 w-12 items-center justify-center rounded-full transition-all active:scale-95',
                        selected
                          ? 'bg-primary-soft text-brand-text ring-2 ring-emerald ring-offset-2 ring-offset-card'
                          : 'bg-muted text-muted-foreground hover:bg-muted/80',
                      )}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="create-group-name"
                className="text-xs font-medium text-muted-foreground"
              >
                Group name
              </label>
              <Input
                id="create-group-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Morning Warriors"
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="create-group-description"
                className="text-xs font-medium text-muted-foreground"
              >
                Description (optional)
              </label>
              <textarea
                id="create-group-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={300}
                placeholder="Early risers hitting 5 workouts a week together!"
                className="w-full resize-none rounded-[14px] border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {error ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] w-full rounded-full"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <span>Create group</span>
              )}
            </Button>
          </form>
        )}
      </div>
    </BottomSheetBackdrop>
  );
}
