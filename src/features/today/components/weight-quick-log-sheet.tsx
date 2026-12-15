'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Calendar, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  saveWeightSnapshot,
  upsertWeightLogWithOffline,
} from '@/features/food/log-queries';
import type { WeightSummaryData } from '@/features/food/log-types';
import { kgToLb, lbToKg, round1, shiftIsoDate } from '@/lib/nutrition';
import { generateUuid } from '@/lib/utils/uuid';
import type { UnitSystem } from '@/types';

interface WeightQuickLogSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  initialWeightKg?: number | null;
  onSaved?: (queued: boolean) => void;
}

export function WeightQuickLogSheet(props: WeightQuickLogSheetProps) {
  if (!props.open) return null;
  return <WeightQuickLogSheetContent {...props} />;
}

function WeightQuickLogSheetContent({
  onOpenChange,
  userId,
  todayIso,
  unitSystem,
  initialWeightKg,
  onSaved,
}: WeightQuickLogSheetProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';
  const unitLabel = isImperial ? 'lb' : 'kg';

  const [logDate, setLogDate] = useState(todayIso);
  const [displayWeight, setDisplayWeight] = useState<number>(() => {
    const baseKg =
      initialWeightKg && Number.isFinite(initialWeightKg) ? initialWeightKg : 70;
    return isImperial ? kgToLb(baseKg, 1) : round1(baseKg);
  });
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function stepWeight(delta: number) {
    setDisplayWeight((cur) => {
      const next = round1(cur + delta);
      const min = isImperial ? 44 : 20;
      const max = isImperial ? 1100 : 500;
      return Math.min(max, Math.max(min, next));
    });
  }

  async function handleSave() {
    if (saving) return;
    setError(null);

    const weightKg = isImperial
      ? lbToKg(displayWeight, 2)
      : Math.round(displayWeight * 100) / 100;

    if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 500) {
      setError(
        isImperial
          ? 'Enter a weight between 45 lb and 1,100 lb.'
          : 'Enter a weight between 20 kg and 500 kg.',
      );
      return;
    }

    setSaving(true);
    const id = generateUuid();
    const trimmedNote = note.trim() || null;
    const queryKey = ['weight', userId];
    const previous = queryClient.getQueryData<WeightSummaryData>(queryKey);

    const newEntry = {
      id,
      user_id: userId,
      log_date: logDate,
      weight_kg: weightKg,
      note: trimmedNote,
      created_at: new Date().toISOString(),
    };

    const nextHistory = [
      ...(previous?.history ?? []).filter((w) => w.log_date !== logDate),
      newEntry,
    ].sort((a, b) => a.log_date.localeCompare(b.log_date));

    const sevenDaysAgo = shiftIsoDate(todayIso, -7);
    const desc = [...nextHistory].reverse();
    const latest = desc[0] ?? newEntry;
    const previousWeek =
      desc.find((w) => w.log_date <= sevenDaysAgo) ??
      (desc.length > 1 ? (desc[desc.length - 1] ?? null) : null);

    const optimistic: WeightSummaryData = {
      latest,
      previousWeek,
      history: nextHistory,
    };
    queryClient.setQueryData(queryKey, optimistic);
    saveWeightSnapshot(userId, optimistic);

    try {
      const { queued } = await upsertWeightLogWithOffline(userId, {
        id,
        logDate,
        weightKg,
        note: trimmedNote,
      });
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
      onOpenChange(false);
      onSaved?.(queued);
    } catch (err) {
      if (previous) {
        queryClient.setQueryData(queryKey, previous);
        saveWeightSnapshot(userId, previous);
      }
      setError(
        err instanceof Error ? err.message : 'Could not save weight. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop ariaLabel="Log weight" onClose={() => onOpenChange(false)}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-foreground">Log weight</h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close weight dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Date pill */}
        <div className="flex justify-center">
          <label className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground">
            <Calendar className="h-3.5 w-3.5 text-brand-text" />
            <input
              type="date"
              value={logDate}
              max={todayIso}
              onChange={(e) => {
                if (e.target.value) setLogDate(e.target.value);
              }}
              aria-label="Weight log date"
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-none"
            />
          </label>
        </div>

        {/* Big Stepper */}
        <div className="flex items-center justify-between rounded-[20px] bg-muted/50 px-4 py-4">
          <button
            type="button"
            onClick={() => stepWeight(-0.1)}
            aria-label={`Decrease weight by 0.1 ${unitLabel}`}
            className="flex h-12 min-w-[54px] items-center justify-center rounded-full border border-border bg-card px-3 text-sm font-bold text-foreground shadow-xs hover:bg-muted active:scale-95"
          >
            -0.1
          </button>

          <div className="flex items-baseline gap-1.5">
            <input
              type="number"
              step="0.1"
              min="20"
              max="1100"
              value={displayWeight}
              onChange={(e) => {
                const v = Number.parseFloat(e.target.value);
                if (Number.isFinite(v)) setDisplayWeight(v);
              }}
              aria-label={`Weight in ${unitLabel}`}
              className="w-24 bg-transparent text-center text-3xl font-bold tracking-tight text-foreground focus:outline-none"
            />
            <span className="text-sm font-semibold text-muted-foreground">
              {unitLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => stepWeight(0.1)}
            aria-label={`Increase weight by 0.1 ${unitLabel}`}
            className="flex h-12 min-w-[54px] items-center justify-center rounded-full border border-border bg-card px-3 text-sm font-bold text-foreground shadow-xs hover:bg-muted active:scale-95"
          >
            +0.1
          </button>
        </div>

        {/* Note */}
        <div>
          <label
            htmlFor="weight-note"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Notes (optional)
          </label>
          <Input
            id="weight-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., morning weigh-in, slept well"
            maxLength={240}
          />
        </div>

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
            'Save'
          )}
        </Button>
      </div>
    </BottomSheetBackdrop>
  );
}
