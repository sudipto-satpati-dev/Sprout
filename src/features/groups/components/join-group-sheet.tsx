'use client';

import { Loader2, Users, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { joinGroupClient } from '@/features/groups/queries';
import { joinGroupSchema } from '@/features/groups/schemas';

interface JoinGroupSheetProps {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
  onJoined: (groupId: string) => void;
}

export function JoinGroupSheet({
  open,
  initialCode = '',
  onClose,
  onJoined,
}: JoinGroupSheetProps) {
  const [code, setCode] = useState(initialCode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleClose() {
    setError(null);
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = joinGroupSchema.safeParse({ code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid invite code.');
      return;
    }

    setSubmitting(true);
    try {
      const groupId = await joinGroupClient(parsed.data.code);
      setCode('');
      onJoined(groupId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join group. Double-check the invite code.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheetBackdrop onClose={handleClose} ariaLabel="Join group with code">
      <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Join with code
              </h2>
              <p className="text-xs text-muted-foreground">
                Enter an 8-character group invite code
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close join group sheet"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="join-invite-code"
              className="text-xs font-medium text-muted-foreground"
            >
              Invite code
            </label>
            <Input
              id="join-invite-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="A1B2C3D4"
              maxLength={24}
              autoCapitalize="characters"
              className="font-mono text-base tracking-widest uppercase"
              required
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Your weight, calories, and progress photos stay private by default. You
            can adjust sharing anytime inside the group.
          </p>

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
                <span>Joining...</span>
              </>
            ) : (
              <span>Join group</span>
            )}
          </Button>
        </form>
      </div>
    </BottomSheetBackdrop>
  );
}
