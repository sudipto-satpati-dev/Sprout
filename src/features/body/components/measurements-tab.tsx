'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Ruler, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  deleteBodyMeasurementWithOffline,
  saveBodySnapshot,
} from '@/features/body/queries';
import type { BodyPageData } from '@/features/body/types';
import { cmToIn, formatHeaderDate, round1 } from '@/lib/nutrition';
import type { BodyMeasurement, UnitSystem } from '@/types';

interface MeasurementsTabProps {
  userId: string;
  unitSystem: UnitSystem;
  measurements: BodyMeasurement[];
  onOpenLogMeasurements: () => void;
}

const MEASUREMENT_FIELDS: {
  key: keyof Pick<
    BodyMeasurement,
    'waist_cm' | 'chest_cm' | 'hips_cm' | 'arm_cm' | 'thigh_cm' | 'body_fat_pct'
  >;
  label: string;
  isPct?: boolean;
}[] = [
  { key: 'waist_cm', label: 'Waist' },
  { key: 'chest_cm', label: 'Chest' },
  { key: 'hips_cm', label: 'Hips' },
  { key: 'arm_cm', label: 'Arm' },
  { key: 'thigh_cm', label: 'Thigh' },
  { key: 'body_fat_pct', label: 'Body fat', isPct: true },
];

function formatVal(
  val: number | null,
  isImperial: boolean,
  isPct?: boolean,
): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (isPct) return `${round1(val)}%`;
  return isImperial ? `${cmToIn(val, 1)} in` : `${round1(val)} cm`;
}

export function MeasurementsTab({
  userId,
  unitSystem,
  measurements,
  onOpenLogMeasurements,
}: MeasurementsTabProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<BodyMeasurement | null>(
    null,
  );

  const latest = measurements[0] ?? null;
  const previous = measurements[1] ?? null;

  async function handleDelete(id: string) {
    setDeletingId(id);
    const bodyKey = ['body', userId];
    const prevBody = queryClient.getQueryData<BodyPageData>(bodyKey);
    if (prevBody) {
      const nextBody: BodyPageData = {
        ...prevBody,
        measurements: prevBody.measurements.filter((m) => m.id !== id),
      };
      queryClient.setQueryData(bodyKey, nextBody);
      saveBodySnapshot(userId, nextBody);
    }

    try {
      const { queued } = await deleteBodyMeasurementWithOffline(userId, id);
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey: bodyKey });
      }
    } catch {
      if (prevBody) {
        queryClient.setQueryData(bodyKey, prevBody);
        saveBodySnapshot(userId, prevBody);
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-3">
        {MEASUREMENT_FIELDS.map((field) => {
          const currentVal = latest ? latest[field.key] : null;
          const prevVal = previous ? previous[field.key] : null;
          const delta =
            currentVal !== null && prevVal !== null
              ? round1(currentVal - prevVal)
              : null;

          return (
            <Card key={field.key} className="p-4 space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{field.label}</p>
              <p className="text-xl font-bold tracking-tight text-foreground">
                {formatVal(currentVal, isImperial, field.isPct)}
              </p>
              <p className="text-[11px] font-medium text-brand-text">
                {delta !== null
                  ? delta === 0
                    ? 'Steady vs last'
                    : `${delta > 0 ? '+' : '-'}${formatVal(
                        Math.abs(delta),
                        isImperial,
                        field.isPct,
                      )} vs last`
                  : latest
                    ? formatHeaderDate(latest.log_date)
                    : 'Not logged yet'}
              </p>
            </Card>
          );
        })}
      </div>

      <Button
        type="button"
        onClick={onOpenLogMeasurements}
        className="w-full fab-shadow"
      >
        <Plus className="h-4 w-4" />
        Log measurements
      </Button>

      {measurements.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Ruler className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">No measurements yet</p>
          <p className="text-xs text-muted-foreground max-w-xs">
            Measurements help show progress when the scale fluctuates from water or muscle.
          </p>
        </Card>
      ) : (
        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-bold text-foreground">History</h2>
          <div className="divide-y divide-border/60">
            {measurements.map((entry) => {
              const summaryParts = MEASUREMENT_FIELDS.filter(
                (f) => entry[f.key] !== null,
              ).map(
                (f) => `${f.label}: ${formatVal(entry[f.key], isImperial, f.isPct)}`,
              );

              return (
                <div
                  key={entry.id}
                  className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-foreground">
                      {formatHeaderDate(entry.log_date)}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {summaryParts.join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === entry.id}
                    onClick={() => setPendingDeleteEntry(entry)}
                    aria-label={`Delete measurements on ${entry.log_date}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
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
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteEntry)}
        title="Delete measurements?"
        description={
          pendingDeleteEntry
            ? `Remove body measurements logged on ${formatHeaderDate(pendingDeleteEntry.log_date)}?`
            : ''
        }
        confirmLabel="Delete"
        loadingLabel="Deleting..."
        loading={Boolean(deletingId)}
        onConfirm={async () => {
          if (!pendingDeleteEntry) return;
          const id = pendingDeleteEntry.id;
          setPendingDeleteEntry(null);
          await handleDelete(id);
        }}
        onClose={() => setPendingDeleteEntry(null)}
      />
    </div>
  );
}
