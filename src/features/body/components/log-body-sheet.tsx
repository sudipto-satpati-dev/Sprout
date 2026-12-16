'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Calendar, ChevronDown, ChevronUp, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  saveBodySnapshot,
  upsertBodyMeasurementWithOffline,
} from '@/features/body/queries';
import type { BodyPageData } from '@/features/body/types';
import {
  saveWeightSnapshot,
  upsertWeightLogWithOffline,
} from '@/features/food/log-queries';
import type { WeightSummaryData } from '@/features/food/log-types';
import { cmToIn, inToCm, kgToLb, lbToKg, round1, shiftIsoDate } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { BodyMeasurement, UnitSystem } from '@/types';

interface LogBodySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  initialWeightKg?: number | null;
  initialMeasurement?: BodyMeasurement | null;
  defaultMeasurementsExpanded?: boolean;
  measurementsOnly?: boolean;
  onSaved?: (queued: boolean) => void;
}

export function LogBodySheet(props: LogBodySheetProps) {
  if (!props.open) return null;
  return <LogBodySheetContent {...props} />;
}

function formatMeasurementInitial(
  cmValue: number | null | undefined,
  isImperial: boolean,
): string {
  if (cmValue === null || cmValue === undefined || !Number.isFinite(cmValue)) {
    return '';
  }
  return String(isImperial ? cmToIn(cmValue, 1) : round1(cmValue));
}

function parseLengthToCm(raw: string, isImperial: boolean): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number.parseFloat(trimmed);
  if (!Number.isFinite(num) || num <= 0) return null;
  return isImperial ? inToCm(num, 1) : round1(num);
}

function parsePct(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number.parseFloat(trimmed);
  if (!Number.isFinite(num) || num <= 0) return null;
  return round1(num);
}

function LogBodySheetContent({
  onOpenChange,
  userId,
  todayIso,
  unitSystem,
  initialWeightKg,
  initialMeasurement,
  defaultMeasurementsExpanded = false,
  measurementsOnly = false,
  onSaved,
}: LogBodySheetProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';
  const weightUnit = isImperial ? 'lb' : 'kg';
  const lengthUnit = isImperial ? 'in' : 'cm';

  const [logDate, setLogDate] = useState(todayIso);
  const [includeWeight, setIncludeWeight] = useState(!measurementsOnly);
  const [displayWeight, setDisplayWeight] = useState<number>(() => {
    const baseKg =
      initialWeightKg && Number.isFinite(initialWeightKg) ? initialWeightKg : 70;
    return isImperial ? kgToLb(baseKg, 1) : round1(baseKg);
  });
  const [measurementsOpen, setMeasurementsOpen] = useState(
    defaultMeasurementsExpanded || measurementsOnly,
  );

  const [waist, setWaist] = useState(() =>
    formatMeasurementInitial(initialMeasurement?.waist_cm, isImperial),
  );
  const [chest, setChest] = useState(() =>
    formatMeasurementInitial(initialMeasurement?.chest_cm, isImperial),
  );
  const [hips, setHips] = useState(() =>
    formatMeasurementInitial(initialMeasurement?.hips_cm, isImperial),
  );
  const [arm, setArm] = useState(() =>
    formatMeasurementInitial(initialMeasurement?.arm_cm, isImperial),
  );
  const [thigh, setThigh] = useState(() =>
    formatMeasurementInitial(initialMeasurement?.thigh_cm, isImperial),
  );
  const [bodyFatPct, setBodyFatPct] = useState(() =>
    initialMeasurement?.body_fat_pct !== null &&
    initialMeasurement?.body_fat_pct !== undefined
      ? String(round1(initialMeasurement.body_fat_pct))
      : '',
  );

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

    const parsedWaist = parseLengthToCm(waist, isImperial);
    const parsedChest = parseLengthToCm(chest, isImperial);
    const parsedHips = parseLengthToCm(hips, isImperial);
    const parsedArm = parseLengthToCm(arm, isImperial);
    const parsedThigh = parseLengthToCm(thigh, isImperial);
    const parsedFat = parsePct(bodyFatPct);

    const hasAnyMeasurement =
      parsedWaist !== null ||
      parsedChest !== null ||
      parsedHips !== null ||
      parsedArm !== null ||
      parsedThigh !== null ||
      parsedFat !== null;

    if (!includeWeight && !hasAnyMeasurement) {
      setError('Enter at least one measurement or toggle weight logging on.');
      return;
    }

    let weightKg: number | null = null;
    if (includeWeight) {
      weightKg = isImperial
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
    }

    setSaving(true);
    let anyQueued = false;

    const weightQueryKey = ['weight', userId];
    const bodyQueryKey = ['body', userId];
    const previousWeightSummary =
      queryClient.getQueryData<WeightSummaryData>(weightQueryKey);
    const previousBody = queryClient.getQueryData<BodyPageData>(bodyQueryKey);

    try {
      if (includeWeight && weightKg !== null) {
        const weightId = generateUuid();
        const trimmedNote = note.trim() || null;

        const newWeightEntry = {
          id: weightId,
          user_id: userId,
          log_date: logDate,
          weight_kg: weightKg,
          note: trimmedNote,
          created_at: new Date().toISOString(),
        };

        const nextHistory = [
          ...(previousWeightSummary?.history ?? []).filter((w) => w.log_date !== logDate),
          newWeightEntry,
        ].sort((a, b) => a.log_date.localeCompare(b.log_date));

        const sevenDaysAgo = shiftIsoDate(todayIso, -7);
        const desc = [...nextHistory].reverse();
        const latest = desc[0] ?? newWeightEntry;
        const previousWeek =
          desc.find((w) => w.log_date <= sevenDaysAgo) ??
          (desc.length > 1 ? (desc[desc.length - 1] ?? null) : null);

        const optimisticWeight: WeightSummaryData = {
          latest,
          previousWeek,
          history: nextHistory,
        };
        queryClient.setQueryData(weightQueryKey, optimisticWeight);
        saveWeightSnapshot(userId, optimisticWeight);

        if (previousBody) {
          const updatedBody: BodyPageData = {
            ...previousBody,
            weightHistory: [
              ...previousBody.weightHistory.filter((w) => w.log_date !== logDate),
              newWeightEntry,
            ].sort((a, b) => a.log_date.localeCompare(b.log_date)),
          };
          queryClient.setQueryData(bodyQueryKey, updatedBody);
          saveBodySnapshot(userId, updatedBody);
        }

        const res = await upsertWeightLogWithOffline(userId, {
          id: weightId,
          logDate,
          weightKg,
          note: trimmedNote,
        });
        anyQueued = anyQueued || res.queued;
      }

      if (hasAnyMeasurement) {
        const measId = generateUuid();
        const res = await upsertBodyMeasurementWithOffline(userId, {
          id: measId,
          logDate,
          waistCm: parsedWaist,
          chestCm: parsedChest,
          hipsCm: parsedHips,
          armCm: parsedArm,
          thighCm: parsedThigh,
          bodyFatPct: parsedFat,
        });
        anyQueued = anyQueued || res.queued;

        const currentBody = queryClient.getQueryData<BodyPageData>(bodyQueryKey);
        if (currentBody) {
          const updatedBody: BodyPageData = {
            ...currentBody,
            measurements: [
              res.row,
              ...currentBody.measurements.filter((m) => m.log_date !== logDate),
            ].sort((a, b) => b.log_date.localeCompare(a.log_date)),
          };
          queryClient.setQueryData(bodyQueryKey, updatedBody);
          saveBodySnapshot(userId, updatedBody);
        }
      }

      if (!anyQueued) {
        void queryClient.invalidateQueries({ queryKey: weightQueryKey });
        void queryClient.invalidateQueries({ queryKey: bodyQueryKey });
      }
      onOpenChange(false);
      onSaved?.(anyQueued);
    } catch (err) {
      if (previousWeightSummary) {
        queryClient.setQueryData(weightQueryKey, previousWeightSummary);
        saveWeightSnapshot(userId, previousWeightSummary);
      }
      if (previousBody) {
        queryClient.setQueryData(bodyQueryKey, previousBody);
        saveBodySnapshot(userId, previousBody);
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save body log. Please check your values and try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop ariaLabel="Log today" onClose={() => onOpenChange(false)}>
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            {measurementsOnly ? 'Log measurements' : 'Log today'}
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close body log dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Date pill */}
        <div className="flex items-center justify-center gap-2">
          <label className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground">
            <Calendar className="h-3.5 w-3.5 text-brand-text" />
            <input
              type="date"
              value={logDate}
              max={todayIso}
              onChange={(e) => {
                if (e.target.value) setLogDate(e.target.value);
              }}
              aria-label="Log date"
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-none"
            />
          </label>
          {measurementsOnly ? (
            <button
              type="button"
              onClick={() => setIncludeWeight((v) => !v)}
              className={cn(
                'min-h-[40px] rounded-full px-3 text-xs font-semibold border transition-colors',
                includeWeight
                  ? 'border-emerald bg-primary-soft text-brand-text'
                  : 'border-border bg-background text-muted-foreground',
              )}
            >
              {includeWeight ? 'Including weight' : '+ Include weight'}
            </button>
          ) : null}
        </div>

        {/* Big Weight Stepper */}
        {includeWeight ? (
          <div className="flex items-center justify-between rounded-[20px] bg-muted/50 px-4 py-4">
            <button
              type="button"
              onClick={() => stepWeight(-0.1)}
              aria-label={`Decrease weight by 0.1 ${weightUnit}`}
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
                aria-label={`Weight in ${weightUnit}`}
                className="w-24 bg-transparent text-center text-3xl font-bold tracking-tight text-foreground focus:outline-none"
              />
              <span className="text-sm font-semibold text-muted-foreground">
                {weightUnit}
              </span>
            </div>

            <button
              type="button"
              onClick={() => stepWeight(0.1)}
              aria-label={`Increase weight by 0.1 ${weightUnit}`}
              className="flex h-12 min-w-[54px] items-center justify-center rounded-full border border-border bg-card px-3 text-sm font-bold text-foreground shadow-xs hover:bg-muted active:scale-95"
            >
              +0.1
            </button>
          </div>
        ) : null}

        {/* Optional Measurements Accordion */}
        <div className="rounded-[18px] border border-border bg-background/70">
          <button
            type="button"
            aria-expanded={measurementsOpen}
            onClick={() => setMeasurementsOpen((prev) => !prev)}
            className="flex min-h-[48px] w-full items-center justify-between px-4 py-2.5 text-left"
          >
            <span className="text-sm font-semibold text-foreground">
              Optional measurements
            </span>
            {measurementsOpen ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {measurementsOpen ? (
            <div className="grid grid-cols-2 gap-3 border-t border-border/60 p-4">
              {[
                {
                  id: 'waist',
                  label: `Waist (${lengthUnit})`,
                  value: waist,
                  set: setWaist,
                },
                {
                  id: 'chest',
                  label: `Chest (${lengthUnit})`,
                  value: chest,
                  set: setChest,
                },
                { id: 'hips', label: `Hips (${lengthUnit})`, value: hips, set: setHips },
                { id: 'arm', label: `Arm (${lengthUnit})`, value: arm, set: setArm },
                {
                  id: 'thigh',
                  label: `Thigh (${lengthUnit})`,
                  value: thigh,
                  set: setThigh,
                },
                {
                  id: 'body-fat',
                  label: 'Body fat (%)',
                  value: bodyFatPct,
                  set: setBodyFatPct,
                },
              ].map((field) => (
                <div key={field.id} className="space-y-1">
                  <label
                    htmlFor={`meas-${field.id}`}
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    {field.label}
                  </label>
                  <Input
                    id={`meas-${field.id}`}
                    type="number"
                    step="0.1"
                    min="0"
                    inputMode="decimal"
                    value={field.value}
                    onChange={(e) => field.set(e.target.value)}
                    placeholder="—"
                    className="h-10"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Notes */}
        {includeWeight ? (
          <div>
            <label
              htmlFor="body-weight-note"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Notes (optional)
            </label>
            <Input
              id="body-weight-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., morning weigh-in, slept well"
              maxLength={240}
            />
          </div>
        ) : null}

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
