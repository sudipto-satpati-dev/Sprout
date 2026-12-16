'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Droplets,
  Flame,
  Loader2,
  Plus,
  Settings2,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  addWaterLogWithOffline,
  deleteWaterLogWithOffline,
  getWaterDayClient,
  saveWaterSnapshot,
} from '@/features/food/log-queries';
import type { WaterDayData } from '@/features/food/log-types';
import { flOzToMl, getShortWeekdayLabel, mlToFlOz } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { UnitSystem } from '@/types';

interface WaterTrackerViewProps {
  userId: string;
  todayIso: string;
  waterTargetMl: number;
  unitSystem: UnitSystem;
  initialWater: WaterDayData;
}

const PRESET_ML = [150, 250, 500] as const;

function formatVolume(ml: number, isImperial: boolean): string {
  if (isImperial) {
    return `${mlToFlOz(ml)} fl oz`;
  }
  if (ml >= 1000) {
    return `${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
  }
  return `${ml} ml`;
}

export function WaterTrackerView({
  userId,
  todayIso,
  waterTargetMl,
  unitSystem,
  initialWater,
}: WaterTrackerViewProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';

  const [customOpen, setCustomOpen] = useState(false);
  const [customAmount, setCustomAmount] = useState(isImperial ? '12' : '350');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [addingWater, setAddingWater] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<{
    id: string;
    amount_ml: number;
  } | null>(null);

  const waterQuery = useQuery({
    queryKey: ['water', userId, todayIso],
    queryFn: () => getWaterDayClient(userId, todayIso, waterTargetMl),
    initialData: initialWater,
    staleTime: 30 * 1000,
  });

  const water = waterQuery.data ?? initialWater;
  const pct =
    waterTargetMl > 0
      ? Math.min(100, Math.round((water.totalMl / waterTargetMl) * 100))
      : 0;

  async function handleAddWater(amountMl: number) {
    if (addingWater) return;
    setAddingWater(true);
    const safeMl = Math.min(3000, Math.max(1, Math.round(amountMl)));
    const id = generateUuid();
    const createdAt = new Date().toISOString();
    const queryKey = ['water', userId, todayIso];
    const previous = queryClient.getQueryData<WaterDayData>(queryKey) ?? water;

    const newLog = {
      id,
      user_id: userId,
      log_date: todayIso,
      amount_ml: safeMl,
      created_at: createdAt,
    };

    const nextTotal = previous.totalMl + safeMl;
    const optimistic: WaterDayData = {
      ...previous,
      totalMl: nextTotal,
      logs: [newLog, ...previous.logs],
      weeklyTotals: previous.weeklyTotals.map((d) =>
        d.date === todayIso ? { ...d, totalMl: nextTotal } : d,
      ),
      streakDays:
        previous.totalMl < waterTargetMl && nextTotal >= waterTargetMl
          ? previous.streakDays + 1
          : previous.streakDays,
    };

    queryClient.setQueryData(queryKey, optimistic);
    saveWaterSnapshot(userId, todayIso, optimistic);

    try {
      const { queued } = await addWaterLogWithOffline(userId, {
        id,
        logDate: todayIso,
        amountMl: safeMl,
      });
      if (queued) {
        setStatusNote('Saved offline · will sync when online');
      } else {
        setStatusNote(null);
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveWaterSnapshot(userId, todayIso, previous);
    } finally {
      setAddingWater(false);
    }
  }

  async function handleDeleteWater(id: string) {
    setDeletingId(id);
    const queryKey = ['water', userId, todayIso];
    const previous = queryClient.getQueryData<WaterDayData>(queryKey) ?? water;
    const target = previous.logs.find((l) => l.id === id);
    if (!target) {
      setDeletingId(null);
      return;
    }

    const nextTotal = Math.max(0, previous.totalMl - target.amount_ml);
    const optimistic: WaterDayData = {
      ...previous,
      totalMl: nextTotal,
      logs: previous.logs.filter((l) => l.id !== id),
      weeklyTotals: previous.weeklyTotals.map((d) =>
        d.date === todayIso ? { ...d, totalMl: nextTotal } : d,
      ),
    };

    queryClient.setQueryData(queryKey, optimistic);
    saveWaterSnapshot(userId, todayIso, optimistic);

    try {
      const { queued } = await deleteWaterLogWithOffline(userId, id);
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveWaterSnapshot(userId, todayIso, previous);
    } finally {
      setDeletingId(null);
    }
  }

  function handleCustomSubmit() {
    const val = Number.parseFloat(customAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    const ml = isImperial ? flOzToMl(val, 0) : Math.round(val);
    setCustomOpen(false);
    void handleAddWater(ml);
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href="/today"
            aria-label="Back to Today"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h2 className="text-xl font-bold tracking-tight text-foreground">Water</h2>
        </div>

        <Link
          href="/settings/goals"
          aria-label="Adjust water goal"
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Settings2 className="h-5 w-5" />
        </Link>
      </div>

      {/* Tank Visualization Card */}
      <Card className="p-5 text-center space-y-4">
        <div className="flex items-center justify-between text-xs font-semibold">
          <Badge variant="sky">Daily hydration</Badge>
          <span className="text-sky-700 dark:text-sky">
            Goal: {formatVolume(waterTargetMl, isImperial)}
          </span>
        </div>

        <div className="relative mx-auto flex h-44 w-36 items-center justify-center overflow-hidden rounded-[28px] border-2 border-sky/40 bg-sky-soft/40">
          <div
            className="absolute bottom-0 left-0 right-0 bg-sky transition-all duration-500"
            style={{ height: `${pct}%` }}
          />
          <span className="relative z-10 rounded-full bg-card/90 px-3 py-1 text-sm font-bold text-foreground shadow-xs">
            {pct}%
          </span>
        </div>

        <div>
          <p className="text-2xl font-bold tracking-tight text-foreground">
            {formatVolume(water.totalMl, isImperial)} of{' '}
            {formatVolume(waterTargetMl, isImperial)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {pct >= 100
              ? 'Daily hydration goal reached — great job!'
              : `${pct}% of daily goal — nice steady pace!`}
          </p>
        </div>
      </Card>

      {/* Quick-add buttons */}
      <div className="grid grid-cols-4 gap-2">
        {PRESET_ML.map((ml) => (
          <button
            key={ml}
            type="button"
            disabled={addingWater}
            onClick={() => void handleAddWater(ml)}
            className="min-h-[44px] rounded-full border border-border bg-card px-2 text-xs font-semibold text-foreground shadow-xs hover:border-sky hover:bg-sky-soft/40 active:scale-95 transition-all disabled:opacity-60"
          >
            +{isImperial ? `${mlToFlOz(ml)} oz` : `${ml} ml`}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setCustomOpen((prev) => !prev)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full bg-sky px-2 text-xs font-bold text-slate-950 shadow-xs hover:opacity-90 active:scale-95 transition-all"
        >
          <Plus className="h-3.5 w-3.5" />
          Custom
        </button>
      </div>

      {customOpen ? (
        <Card className="flex items-center gap-2 p-3">
          <Input
            type="number"
            min={1}
            max={isImperial ? 100 : 3000}
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value)}
            aria-label={`Custom water amount in ${isImperial ? 'fl oz' : 'ml'}`}
            className="h-11"
          />
          <span className="text-xs font-semibold text-muted-foreground shrink-0">
            {isImperial ? 'fl oz' : 'ml'}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={addingWater}
            onClick={handleCustomSubmit}
          >
            {addingWater ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
          </Button>
        </Card>
      ) : null}

      {statusNote ? (
        <p className="text-center text-xs font-medium text-brand-text">{statusNote}</p>
      ) : null}

      {/* Hydration Streak Banner */}
      <Card className="flex items-center gap-3 p-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-macro-carbs/15 text-macro-carbs">
          <Flame className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold text-foreground">
            {water.streakDays > 0
              ? `${water.streakDays} ${water.streakDays === 1 ? 'day' : 'days'} hitting your goal`
              : 'Every sip counts'}
          </p>
          <p className="text-xs text-muted-foreground">
            {water.streakDays > 0
              ? 'Keep the momentum going!'
              : 'Hit your daily water target to start a streak.'}
          </p>
        </div>
      </Card>

      {/* Weekly Bar Chart */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="text-sm font-bold text-foreground">This week</h3>
          <span className="text-sky-700 dark:text-sky font-medium">
            Goal: {formatVolume(waterTargetMl, isImperial)}
          </span>
        </div>

        <div className="relative grid grid-cols-7 gap-2 pt-2">
          <div className="pointer-events-none absolute left-0 right-0 top-6 border-t border-dashed border-sky/50" />
          {water.weeklyTotals.map((day) => {
            const ratio =
              waterTargetMl > 0 ? Math.min(1, day.totalMl / waterTargetMl) : 0;
            const barHeightPct = Math.max(8, Math.round(ratio * 100));
            const isToday = day.date === todayIso;
            const reached = day.totalMl >= waterTargetMl;

            return (
              <div key={day.date} className="flex flex-col items-center gap-1.5">
                <div className="flex h-24 w-full items-end justify-center">
                  <div
                    className={cn(
                      'w-full max-w-[26px] rounded-t-lg transition-all duration-300',
                      reached ? 'bg-sky' : day.totalMl > 0 ? 'bg-sky/55' : 'bg-muted',
                    )}
                    style={{ height: `${barHeightPct}%` }}
                    title={`${day.date}: ${formatVolume(day.totalMl, isImperial)}`}
                  />
                </div>
                <span
                  className={cn(
                    'text-[11px]',
                    isToday
                      ? 'font-bold text-sky-700 dark:text-sky'
                      : 'text-muted-foreground',
                  )}
                >
                  {getShortWeekdayLabel(day.date)}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Today's Log */}
      <Card className="p-4 space-y-3">
        <h3 className="text-sm font-bold text-foreground">Today&apos;s log</h3>

        {water.logs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <Image
              src="/empty-states/water.png"
              alt="No water logged today"
              width={112}
              height={112}
              className="h-24 w-24 object-contain"
            />
            <p className="text-xs text-muted-foreground">
              No water logged today yet. Tap a quick-add button above to start!
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {water.logs.map((entry) => {
              const timeStr = new Intl.DateTimeFormat('en-US', {
                hour: 'numeric',
                minute: '2-digit',
              }).format(new Date(entry.created_at));

              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-soft text-sky-700 dark:text-sky">
                      <Droplets className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-medium text-foreground">
                      {timeStr} — {formatVolume(entry.amount_ml, isImperial)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === entry.id}
                    onClick={() =>
                      setPendingDeleteEntry({
                        id: entry.id,
                        amount_ml: entry.amount_ml,
                      })
                    }
                    aria-label={`Delete ${entry.amount_ml} ml entry`}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    {deletingId === entry.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(pendingDeleteEntry)}
        title="Delete water log?"
        description={
          pendingDeleteEntry
            ? `Remove ${formatVolume(pendingDeleteEntry.amount_ml, isImperial)} from today's hydration log?`
            : ''
        }
        confirmLabel="Delete"
        loadingLabel="Deleting..."
        loading={Boolean(deletingId)}
        onConfirm={async () => {
          if (!pendingDeleteEntry) return;
          const id = pendingDeleteEntry.id;
          setPendingDeleteEntry(null);
          await handleDeleteWater(id);
        }}
        onClose={() => setPendingDeleteEntry(null)}
      />
    </div>
  );
}
