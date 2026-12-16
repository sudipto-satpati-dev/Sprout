'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Loader2,
  Lock,
  Scale,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { updateGroupShareSettingsClient } from '@/features/groups/queries';
import {
  SHARE_CATEGORY_META,
  type ShareSettingKey,
  type ShareSettings,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

const CATEGORY_ICONS: Record<ShareSettingKey, typeof CheckCircle2> = {
  habits: CheckCircle2,
  workouts: Dumbbell,
  water: Droplets,
  streaks: Flame,
  home_cooking: Utensils,
  calories: Utensils,
  weight: Scale,
  photos: Camera,
};

interface GroupSharingViewProps {
  groupId: string;
  groupName: string;
  userId: string;
  initialSettings: ShareSettings;
}

export function GroupSharingView({
  groupId,
  groupName,
  userId,
  initialSettings,
}: GroupSharingViewProps) {
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<ShareSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleKey(key: ShareSettingKey) {
    setSavedToast(false);
    setSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSavedToast(false);
    try {
      await updateGroupShareSettingsClient(groupId, userId, settings);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['groups-home', userId] }),
      ]);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          href={`/groups/${groupId}`}
          aria-label="Back to group"
          className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold tracking-tight text-foreground">
            What this group can see
          </h2>
          <p className="truncate text-xs text-muted-foreground">{groupName}</p>
        </div>
      </div>

      {/* Toggle Rows Card */}
      <Card
        aria-label="Group sharing permissions"
        className="divide-y divide-border/60 overflow-hidden p-0"
      >
        {SHARE_CATEGORY_META.map((cat) => {
          const enabled = settings[cat.key];
          const Icon = CATEGORY_ICONS[cat.key];

          return (
            <div
              key={cat.key}
              className="flex min-h-[72px] items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={cn(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors',
                    enabled
                      ? 'bg-primary-soft text-brand-text'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {cat.label}
                    </p>
                    {cat.sensitive ? (
                      <Lock
                        aria-label="Private by default"
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                      />
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {cat.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={`Share ${cat.label}`}
                onClick={() => toggleKey(cat.key)}
                className={cn(
                  'relative flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  enabled ? 'bg-emerald' : 'bg-muted-foreground/30',
                )}
              >
                <span
                  className={cn(
                    'h-6 w-6 rounded-full bg-white shadow-sm transition-transform',
                    enabled ? 'translate-x-5' : 'translate-x-0',
                  )}
                />
              </button>
            </div>
          );
        })}
      </Card>

      {/* Soft Tinted Info Banner */}
      <div className="flex items-center gap-3 rounded-[20px] bg-muted/60 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <p className="text-xs text-muted-foreground">
          Private items never appear on leaderboards or feeds. Changes take effect
          immediately for everyone in this group.
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-center text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {savedToast ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-xs font-semibold text-background"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald" />
          <span>Sharing settings saved</span>
        </div>
      ) : null}

      <Button
        type="button"
        disabled={saving}
        onClick={handleSave}
        className="min-h-[52px] w-full rounded-full shadow-md"
      >
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Saving...</span>
          </>
        ) : (
          <span>Save</span>
        )}
      </Button>
    </div>
  );
}
