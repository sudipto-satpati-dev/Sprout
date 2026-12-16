'use client';

import { ArrowLeft, Loader2, ShieldCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { GroupIconBadge } from '@/features/groups/components/group-avatar';
import { joinGroupClient } from '@/features/groups/queries';
import { joinGroupSchema } from '@/features/groups/schemas';
import type { InvitePreviewData } from '@/features/groups/types';

interface JoinInviteCardProps {
  initialCode: string;
  preview: InvitePreviewData | null;
}

export function JoinInviteCard({ initialCode, preview }: JoinInviteCardProps) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = joinGroupSchema.safeParse({ code });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid invite code.');
      return;
    }

    setJoining(true);
    try {
      const groupId = await joinGroupClient(parsed.data.code);
      router.replace(`/groups/${groupId}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join group. Check the invite code.',
      );
      setJoining(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Link
          href="/groups"
          aria-label="Back to groups"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h2 className="text-lg font-bold text-foreground">Join group</h2>
      </div>

      {preview ? (
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <GroupIconBadge icon={preview.icon} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-foreground">
                {preview.name}
              </h3>
              <p className="text-xs text-muted-foreground">
                {preview.memberCount}{' '}
                {preview.memberCount === 1 ? 'member' : 'members'}
              </p>
            </div>
          </div>

          {preview.description ? (
            <p className="text-sm text-muted-foreground">{preview.description}</p>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-[14px] bg-muted/60 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
            <span>
              Your calories, weight, and progress photos stay private by default.
            </span>
          </div>

          {preview.alreadyMember ? (
            <Link
              href={`/groups/${preview.id}`}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-pressed"
            >
              Open group
            </Link>
          ) : (
            <form onSubmit={handleJoin}>
              <Button
                type="submit"
                disabled={joining}
                className="min-h-[48px] w-full rounded-full"
              >
                {joining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Joining...</span>
                  </>
                ) : (
                  <>
                    <Users className="h-4 w-4" />
                    <span>Join {preview.name}</span>
                  </>
                )}
              </Button>
            </form>
          )}
        </Card>
      ) : (
        <Card className="space-y-4 p-5">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Enter an invite code
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Ask a friend for their 8-character Sprout group invite code.
            </p>
          </div>
          <form onSubmit={handleJoin} className="space-y-3">
            <Input
              aria-label="Invite code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="A1B2C3D4"
              maxLength={24}
              className="font-mono tracking-widest uppercase"
              required
            />
            {error ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              disabled={joining}
              className="min-h-[48px] w-full rounded-full"
            >
              {joining ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Joining...</span>
                </>
              ) : (
                <span>Join group</span>
              )}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
