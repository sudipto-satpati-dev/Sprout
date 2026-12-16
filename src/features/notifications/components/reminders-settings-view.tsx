'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BellRing,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Scale,
  Smartphone,
  Sunrise,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  enableBrowserPushClient,
  fetchPushStatusClient,
  upsertReminderSettingClient,
} from '@/features/notifications/queries';
import type { ReminderType } from '@/features/notifications/schemas';
import type { HydratedReminderSetting } from '@/features/notifications/server-queries';
import { formatMinutes12h } from '@/lib/push/schedule';
import { cn } from '@/lib/utils/cn';

interface RemindersSettingsViewProps {
  userId: string;
  initialSettings: HydratedReminderSetting[];
}

const WEEKDAY_BUTTONS = [
  { day: 1, short: 'M', label: 'Monday' },
  { day: 2, short: 'T', label: 'Tuesday' },
  { day: 3, short: 'W', label: 'Wednesday' },
  { day: 4, short: 'T', label: 'Thursday' },
  { day: 5, short: 'F', label: 'Friday' },
  { day: 6, short: 'S', label: 'Saturday' },
  { day: 7, short: 'S', label: 'Sunday' },
];

const WATER_INTERVAL_OPTIONS = [
  { value: 60, label: 'Every 1h' },
  { value: 120, label: 'Every 2h' },
  { value: 180, label: 'Every 3h' },
  { value: 240, label: 'Every 4h' },
];

function getReminderVisual(type: ReminderType) {
  switch (type) {
    case 'water':
      return { icon: Droplets, boxClass: 'bg-sky-soft text-sky' };
    case 'breakfast':
      return { icon: Sunrise, boxClass: 'bg-macro-carbs/15 text-macro-carbs' };
    case 'lunch':
      return { icon: Utensils, boxClass: 'bg-primary-soft text-brand-text' };
    case 'dinner':
      return {
        icon: UtensilsCrossed,
        boxClass: 'bg-macro-protein/15 text-macro-protein',
      };
    case 'gym':
      return { icon: Dumbbell, boxClass: 'bg-primary-soft text-brand-text' };
    case 'weigh_in':
      return { icon: Scale, boxClass: 'bg-primary-soft text-brand-text' };
    case 'bedtime':
      return { icon: Moon, boxClass: 'bg-macro-protein/15 text-macro-protein' };
    case 'streak_risk':
      return { icon: Flame, boxClass: 'bg-coral/15 text-coral' };
  }
}

function formatDaysSummary(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Daily';
  const names = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return sorted.map((d) => names[d] ?? '').filter(Boolean).join(', ');
}

function buildRowChipText(item: HydratedReminderSetting): string {
  if (item.type === 'water' && item.interval_minutes && item.end_time_local) {
    const hrs = Math.round((item.interval_minutes / 60) * 10) / 10;
    return `Every ${hrs}h • ${formatMinutes12h(item.time_local)}–${formatMinutes12h(item.end_time_local)}`;
  }
  const timeText = formatMinutes12h(item.time_local);
  if (item.days.length < 7) {
    return `${formatDaysSummary(item.days)} • ${timeText}`;
  }
  return timeText;
}

export function RemindersSettingsView({
  userId,
  initialSettings,
}: RemindersSettingsViewProps) {
  const [settings, setSettings] = useState<HydratedReminderSetting[]>(initialSettings);
  const [expandedType, setExpandedType] = useState<ReminderType | null>('weigh_in');
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { data: pushStatus, refetch: refetchPushStatus } = useQuery({
    queryKey: ['push-status', userId],
    queryFn: fetchPushStatusClient,
    staleTime: 60_000,
  });

  const saveMutation = useMutation({
    mutationFn: (nextItem: HydratedReminderSetting) =>
      upsertReminderSettingClient(userId, {
        type: nextItem.type,
        enabled: nextItem.enabled,
        time_local: nextItem.time_local,
        end_time_local: nextItem.end_time_local,
        interval_minutes: nextItem.interval_minutes,
        days: nextItem.days,
      }),
    onError: (err) => {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save reminder setting.',
      );
    },
    onSuccess: () => {
      setSaveError(null);
    },
  });

  function updateSetting(
    type: ReminderType,
    updater: (prev: HydratedReminderSetting) => HydratedReminderSetting,
  ) {
    let updatedRow: HydratedReminderSetting | null = null;
    setSettings((prev) =>
      prev.map((row) => {
        if (row.type !== type) return row;
        updatedRow = updater(row);
        return updatedRow;
      }),
    );
    if (updatedRow) {
      saveMutation.mutate(updatedRow);
    }
  }

  async function handleEnablePush() {
    if (!pushStatus?.publicKey) {
      setPushMessage(
        'Push keys are not configured on this server yet. In-app reminders are still active.',
      );
      return;
    }
    setEnablingPush(true);
    setPushMessage(null);
    const result = await enableBrowserPushClient(pushStatus.publicKey);
    setEnablingPush(false);
    if (result.ok) {
      setPushMessage('Push notifications enabled for this device.');
      void refetchPushStatus();
    } else {
      setPushMessage(result.message);
    }
  }

  const pushEnabled = (pushStatus?.subscriptionCount ?? 0) > 0;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href="/me"
            aria-label="Back to Me"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <h2 className="text-xl font-bold tracking-tight text-foreground">Reminders</h2>
        </div>

        <Link
          href="/notifications"
          className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold text-brand-text hover:bg-primary-soft"
        >
          View inbox
        </Link>
      </div>

      {/* Web Push Banner */}
      <Card className="border-emerald/25 bg-primary-soft/65 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald/15 text-brand-text">
              <BellRing className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {pushEnabled ? 'Push notifications enabled' : 'Enable push notifications'}
              </p>
              <p className="text-xs text-muted-foreground">
                {pushStatus && !pushStatus.configured
                  ? 'In-app notifications active (VAPID push optional).'
                  : 'Get gentle nudges even when Sprout is closed.'}
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={enablingPush || pushEnabled}
            onClick={handleEnablePush}
            className="shrink-0"
          >
            {enablingPush ? 'Enabling...' : pushEnabled ? 'Enabled' : 'Allow'}
          </Button>
        </div>

        {pushMessage ? (
          <p className="mt-2.5 text-xs font-medium text-brand-text">{pushMessage}</p>
        ) : null}
      </Card>

      {saveError ? (
        <div
          role="alert"
          className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {saveError}
        </div>
      ) : null}

      {/* Reminders List Card */}
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        {settings.map((item) => {
          const { icon: Icon, boxClass } = getReminderVisual(item.type);
          const expanded = expandedType === item.type;

          return (
            <div
              key={item.type}
              className={cn(
                'p-4 transition-colors',
                expanded && 'bg-muted/35',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedType((prev) => (prev === item.type ? null : item.type))
                  }
                  aria-expanded={expanded}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      boxClass,
                    )}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{item.label}</p>
                    <span className="mt-1 inline-block rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      {buildRowChipText(item)}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={item.enabled}
                  aria-label={`Toggle ${item.label} reminder`}
                  onClick={() =>
                    updateSetting(item.type, (prev) => ({
                      ...prev,
                      enabled: !prev.enabled,
                    }))
                  }
                  className={cn(
                    'relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    item.enabled ? 'bg-emerald' : 'bg-muted',
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none inline-block h-6 w-6 rounded-full bg-card shadow-sm transition-transform',
                      item.enabled ? 'translate-x-6' : 'translate-x-0',
                    )}
                  />
                </button>
              </div>

              {expanded ? (
                <div className="mt-3.5 space-y-3 pl-[52px]">
                  <div
                    role="group"
                    aria-label={`Select days for ${item.label}`}
                    className="flex items-center justify-between gap-1"
                  >
                    {WEEKDAY_BUTTONS.map(({ day, short, label }) => {
                      const selected = item.days.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-label={`${label} for ${item.label}`}
                          aria-pressed={selected}
                          onClick={() =>
                            updateSetting(item.type, (prev) => {
                              const exists = prev.days.includes(day);
                              if (exists && prev.days.length === 1) {
                                return prev; // keep at least 1 day selected
                              }
                              const nextDays = exists
                                ? prev.days.filter((d) => d !== day)
                                : [...prev.days, day].sort((a, b) => a - b);
                              return { ...prev, days: nextDays };
                            })
                          }
                          className={cn(
                            'flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold transition-all active:scale-95',
                            selected
                              ? 'bg-primary text-primary-foreground'
                              : 'border border-border bg-card text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {short}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-medium text-foreground">
                      <Clock className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
                      <span className="sr-only">Reminder time for {item.label}</span>
                      <input
                        type="time"
                        value={item.time_local}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          updateSetting(item.type, (prev) => ({
                            ...prev,
                            time_local: val,
                          }));
                        }}
                        className="bg-transparent text-sm font-semibold text-foreground focus:outline-none"
                      />
                    </label>

                    {item.type === 'water' ? (
                      <>
                        <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground">
                          <span className="text-muted-foreground">Until</span>
                          <input
                            type="time"
                            aria-label="Water reminder end time"
                            value={item.end_time_local ?? '20:00'}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              updateSetting(item.type, (prev) => ({
                                ...prev,
                                end_time_local: val,
                              }));
                            }}
                            className="bg-transparent text-xs font-semibold text-foreground focus:outline-none"
                          />
                        </label>
                        <select
                          aria-label="Water reminder interval"
                          value={item.interval_minutes ?? 120}
                          onChange={(e) =>
                            updateSetting(item.type, (prev) => ({
                              ...prev,
                              interval_minutes: Number.parseInt(e.target.value, 10),
                            }))
                          }
                          className="min-h-[44px] rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground"
                        >
                          {WATER_INTERVAL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </Card>

      {/* Bottom iOS Tip Card */}
      <Card className="flex items-start gap-3 bg-muted/45 p-4">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card text-muted-foreground">
          <Smartphone className="h-4 w-4" strokeWidth={1.75} />
        </div>
        <p className="text-sm leading-5 text-muted-foreground">
          On iPhone, add Sprout to your Home Screen to receive push notifications. Your
          in-app inbox works everywhere automatically.
        </p>
      </Card>
    </div>
  );
}
