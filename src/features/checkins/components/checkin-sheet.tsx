'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Leaf,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  Thermometer,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  getCheckinsOverviewClient,
  saveCheckinsSnapshot,
  upsertDailyCheckinWithOffline,
} from '@/features/checkins/queries';
import type { CheckinsOverviewData } from '@/features/checkins/types';
import { saveHabitsSnapshot } from '@/features/habits/queries';
import type { HabitsOverviewData } from '@/features/habits/types';
import { computeCheckinCorrelations, MIN_DAYS_FOR_CORRELATIONS } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { DailyCheckin } from '@/types';

const MOOD_OPTIONS = [
  { value: 1, emoji: '😔', label: 'Mood 1 of 5: Low' },
  { value: 2, emoji: '😕', label: 'Mood 2 of 5: Down' },
  { value: 3, emoji: '😐', label: 'Mood 3 of 5: Okay' },
  { value: 4, emoji: '🙂', label: 'Mood 4 of 5: Good' },
  { value: 5, emoji: '😄', label: 'Mood 5 of 5: Great' },
];

const ENERGY_OPTIONS = [
  { value: 1, emoji: '🪫', label: 'Energy 1 of 5: Drained' },
  { value: 2, emoji: '🥱', label: 'Energy 2 of 5: Tired' },
  { value: 3, emoji: '😌', label: 'Energy 3 of 5: Steady' },
  { value: 4, emoji: '⚡', label: 'Energy 4 of 5: Energized' },
  { value: 5, emoji: '🚀', label: 'Energy 5 of 5: Charged' },
];

const STRESS_OPTIONS = [
  { value: 1, emoji: '🌿', label: 'Stress 1 of 5: Calm' },
  { value: 2, emoji: '🙂', label: 'Stress 2 of 5: Light' },
  { value: 3, emoji: '😬', label: 'Stress 3 of 5: Moderate' },
  { value: 4, emoji: '😫', label: 'Stress 4 of 5: High' },
  { value: 5, emoji: '🤯', label: 'Stress 5 of 5: Overwhelmed' },
];

function formatSleepDuration(hours: number): string {
  const whole = Math.floor(hours);
  const mins = Math.round((hours - whole) * 60);
  if (mins === 0) return `${whole} h`;
  return `${whole} h ${mins} min`;
}

function calcSleepFromTimes(bed: string, wake: string): number | null {
  if (!bed || !wake) return null;
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  if (
    bh === undefined ||
    bm === undefined ||
    wh === undefined ||
    wm === undefined ||
    !Number.isFinite(bh) ||
    !Number.isFinite(bm) ||
    !Number.isFinite(wh) ||
    !Number.isFinite(wm)
  ) {
    return null;
  }
  const bedMins = bh * 60 + bm;
  let wakeMins = wh * 60 + wm;
  if (wakeMins <= bedMins) {
    wakeMins += 24 * 60;
  }
  const diffHours = (wakeMins - bedMins) / 60;
  return Math.round(diffHours * 2) / 2;
}

interface CheckInSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  todayIso: string;
  initialData?: CheckinsOverviewData;
}

export function CheckInSheet(props: CheckInSheetProps) {
  if (!props.open) return null;
  return <CheckInSheetContent {...props} />;
}

function CheckInSheetContent({
  onOpenChange,
  userId,
  todayIso,
  initialData,
}: CheckInSheetProps) {
  const queryClient = useQueryClient();

  const checkinsQuery = useQuery({
    queryKey: ['checkins', userId],
    queryFn: () => getCheckinsOverviewClient(userId, todayIso),
    initialData,
    staleTime: 30 * 1000,
  });

  const existing =
    checkinsQuery.data?.todayCheckin ??
    checkinsQuery.data?.history.find((c) => c.log_date === todayIso) ??
    null;

  const [sleepHours, setSleepHours] = useState<number>(
    existing?.sleep_hours ?? 7.5,
  );
  const [bedTime, setBedTime] = useState<string>(
    existing?.bed_time ? existing.bed_time.slice(0, 5) : '23:15',
  );
  const [wakeTime, setWakeTime] = useState<string>(
    existing?.wake_time ? existing.wake_time.slice(0, 5) : '06:45',
  );
  const [mood, setMood] = useState<number | null>(existing?.mood ?? 4);
  const [energy, setEnergy] = useState<number | null>(existing?.energy ?? 3);
  const [stress, setStress] = useState<number | null>(existing?.stress ?? 2);
  const [note, setNote] = useState<string>(existing?.note ?? '');
  const [isRestDay, setIsRestDay] = useState<boolean>(
    Boolean(existing?.is_rest_day),
  );
  const [isSickDay, setIsSickDay] = useState<boolean>(
    Boolean(existing?.is_sick_day),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const correlations = useMemo(
    () => computeCheckinCorrelations(checkinsQuery.data?.history ?? []),
    [checkinsQuery.data?.history],
  );

  function handleTimeChange(nextBed: string, nextWake: string) {
    setBedTime(nextBed);
    setWakeTime(nextWake);
    const computed = calcSleepFromTimes(nextBed, nextWake);
    if (computed !== null && computed >= 0 && computed <= 16) {
      setSleepHours(computed);
    }
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError(null);

    const checkinId = existing?.id ?? generateUuid();
    const checkinsKey = ['checkins', userId];
    const habitsKey = ['habits', userId];
    const previousCheckins =
      queryClient.getQueryData<CheckinsOverviewData>(checkinsKey);
    const previousHabits =
      queryClient.getQueryData<HabitsOverviewData>(habitsKey);

    const newEntry: DailyCheckin = {
      id: checkinId,
      user_id: userId,
      log_date: todayIso,
      sleep_hours: sleepHours,
      bed_time: bedTime || null,
      wake_time: wakeTime || null,
      mood,
      energy,
      stress,
      steps: existing?.steps ?? null,
      note: note.trim() || null,
      is_rest_day: isRestDay,
      is_sick_day: isSickDay,
      created_at: existing?.created_at ?? new Date().toISOString(),
    };

    if (previousCheckins) {
      const nextHistory = [
        newEntry,
        ...previousCheckins.history.filter((c) => c.log_date !== todayIso),
      ].sort((a, b) => b.log_date.localeCompare(a.log_date));
      const optimistic: CheckinsOverviewData = {
        todayCheckin: newEntry,
        history: nextHistory,
      };
      queryClient.setQueryData(checkinsKey, optimistic);
      saveCheckinsSnapshot(userId, optimistic);
    }

    if (previousHabits) {
      const protectedDay = isRestDay || isSickDay;
      const nextProtected = protectedDay
        ? Array.from(new Set([...previousHabits.protectedDates, todayIso]))
        : previousHabits.protectedDates.filter((d) => d !== todayIso);
      const nextHabits: HabitsOverviewData = {
        ...previousHabits,
        protectedDates: nextProtected,
        todayCheckin: newEntry,
      };
      queryClient.setQueryData(habitsKey, nextHabits);
      saveHabitsSnapshot(userId, nextHabits);
    }

    try {
      const { queued } = await upsertDailyCheckinWithOffline(userId, {
        id: checkinId,
        logDate: todayIso,
        sleepHours,
        bedTime: bedTime || null,
        wakeTime: wakeTime || null,
        mood,
        energy,
        stress,
        steps: existing?.steps ?? null,
        note: note.trim() || null,
        isRestDay,
        isSickDay,
      });
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey: checkinsKey });
        void queryClient.invalidateQueries({ queryKey: habitsKey });
      }
      onOpenChange(false);
    } catch (err) {
      if (previousCheckins) {
        queryClient.setQueryData(checkinsKey, previousCheckins);
        saveCheckinsSnapshot(userId, previousCheckins);
      }
      if (previousHabits) {
        queryClient.setQueryData(habitsKey, previousHabits);
        saveHabitsSnapshot(userId, previousHabits);
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save check-in. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Daily sleep and mood check-in"
      onClose={() => onOpenChange(false)}
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            How are you today?
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close check-in dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sleep Card */}
        <Card className="bg-background/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
              <Moon className="h-4 w-4 text-brand-text" />
              Sleep
            </span>
            <span className="text-sm font-bold text-brand-text">
              {formatSleepDuration(sleepHours)}
            </span>
          </div>

          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={14}
              step={0.5}
              value={sleepHours}
              onChange={(e) => setSleepHours(Number(e.target.value))}
              aria-label="Hours slept"
              className="w-full accent-primary cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>0 h</span>
              <span>7 h</span>
              <span>14 h</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between gap-1 rounded-full border border-border bg-card px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Moon className="h-3.5 w-3.5" />
                Bed
              </span>
              <input
                type="time"
                aria-label="Bedtime"
                value={bedTime}
                onChange={(e) => handleTimeChange(e.target.value, wakeTime)}
                className="bg-transparent font-semibold text-foreground focus:outline-none"
              />
            </label>

            <label className="flex items-center justify-between gap-1 rounded-full border border-border bg-card px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Sun className="h-3.5 w-3.5" />
                Wake
              </span>
              <input
                type="time"
                aria-label="Wake time"
                value={wakeTime}
                onChange={(e) => handleTimeChange(bedTime, e.target.value)}
                className="bg-transparent font-semibold text-foreground focus:outline-none"
              />
            </label>
          </div>
        </Card>

        {/* Mood, Energy, Stress */}
        <Card className="bg-background/70 p-4 space-y-4">
          {[
            { title: 'Mood', options: MOOD_OPTIONS, value: mood, onChange: setMood },
            {
              title: 'Energy',
              options: ENERGY_OPTIONS,
              value: energy,
              onChange: setEnergy,
            },
            {
              title: 'Stress',
              options: STRESS_OPTIONS,
              value: stress,
              onChange: setStress,
            },
          ].map((group) => (
            <div key={group.title} className="space-y-2">
              <p className="text-xs font-semibold text-foreground">{group.title}</p>
              <div className="grid grid-cols-5 gap-2">
                {group.options.map((opt) => {
                  const selected = group.value === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-label={opt.label}
                      aria-pressed={selected}
                      onClick={() => group.onChange(opt.value)}
                      className={cn(
                        'flex h-12 items-center justify-center rounded-full text-2xl transition-all active:scale-95',
                        selected
                          ? 'bg-primary-soft ring-2 ring-emerald scale-105'
                          : 'bg-card border border-border/60 hover:bg-muted',
                      )}
                    >
                      <span aria-hidden="true">{opt.emoji}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </Card>

        {/* Note */}
        <div>
          <label
            htmlFor="checkin-note"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Note (optional)
          </label>
          <Input
            id="checkin-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Anything on your mind today?"
            maxLength={400}
          />
        </div>

        {/* Rest Day & Sick Day Protection */}
        <Card className="divide-y divide-border/60 bg-background/70 p-0 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Leaf className="h-4 w-4 text-brand-text" />
              <div>
                <p className="text-sm font-semibold text-foreground">Rest day</p>
                <p className="text-[11px] text-muted-foreground">
                  Your streaks stay safe
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isRestDay}
              aria-label="Rest day toggle"
              onClick={() => setIsRestDay((v) => !v)}
              className={cn(
                'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
                isRestDay ? 'bg-primary' : 'bg-muted',
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                  isRestDay ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Thermometer className="h-4 w-4 text-sky" />
              <div>
                <p className="text-sm font-semibold text-foreground">Sick day</p>
                <p className="text-[11px] text-muted-foreground">
                  Take care of yourself without breaking streaks
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isSickDay}
              aria-label="Sick day toggle"
              onClick={() => setIsSickDay((v) => !v)}
              className={cn(
                'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
                isSickDay ? 'bg-primary' : 'bg-muted',
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                  isSickDay ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>
        </Card>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <Button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="w-full fab-shadow"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            'Save check-in'
          )}
        </Button>

        {/* Insights below the fold */}
        <Card className="bg-primary-soft/60 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-text" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-text">
              Patterns &amp; insights
            </h3>
          </div>

          {!correlations.ready ? (
            <div className="space-y-1.5">
              <p className="text-xs text-foreground">
                Log {MIN_DAYS_FOR_CORRELATIONS} days of check-ins to unlock sleep &amp;
                mood insights ({correlations.daysLogged} of {MIN_DAYS_FOR_CORRELATIONS}{' '}
                logged).
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-card">
                <div
                  className="h-full rounded-full bg-emerald"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (correlations.daysLogged / MIN_DAYS_FOR_CORRELATIONS) * 100,
                      ),
                    )}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {correlations.insights.map((insight) => (
                <div
                  key={insight.id}
                  className="rounded-[14px] bg-card px-3 py-2.5 space-y-0.5"
                >
                  <p className="text-xs font-bold text-foreground">{insight.title}</p>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {insight.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </BottomSheetBackdrop>
  );
}
