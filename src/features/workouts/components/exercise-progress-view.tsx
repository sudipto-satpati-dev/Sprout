'use client';

import { ArrowLeft, ChevronRight, Info, Star, TrendingUp, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Card } from '@/components/ui/card';
import { buildExerciseProgressData } from '@/features/workouts/normalizers';
import { readWorkoutsSnapshotRaw } from '@/features/workouts/queries';
import type {
  ExerciseProgressData,
  WorkoutsOverviewData,
} from '@/features/workouts/types';
import {
  formatEquipmentLabel,
  formatFriendlyDate,
  formatMuscleLabel,
  getRangeStartIso,
  kgToLb,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { UnitSystem } from '@/types';

const RANGES = ['1M', '3M', '6M', 'All'] as const;
type RangeKey = (typeof RANGES)[number];

interface ExerciseProgressViewProps {
  userId: string;
  exerciseId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  initialData: ExerciseProgressData | null;
}

function formatWeight(kg: number | null, unitSystem: UnitSystem): string {
  if (kg === null || kg <= 0) return '0';
  if (unitSystem === 'imperial') return `${kgToLb(kg, 1)} lb`;
  return `${Math.round(kg * 10) / 10} kg`;
}

function formatWeightShort(kg: number | null, unitSystem: UnitSystem): string {
  if (kg === null || kg <= 0) return 'BW';
  if (unitSystem === 'imperial') return `${kgToLb(kg, 1)}`;
  return `${Math.round(kg * 10) / 10}`;
}

export function ExerciseProgressView({
  userId,
  exerciseId,
  todayIso,
  unitSystem,
  initialData,
}: ExerciseProgressViewProps) {
  const [range, setRange] = useState<RangeKey>('3M');

  const rawSnapshot = useSyncExternalStore(
    () => () => {},
    () => (initialData ? null : readWorkoutsSnapshotRaw(userId)),
    () => null,
  );

  const data = useMemo<ExerciseProgressData | null>(() => {
    if (initialData) return initialData;
    if (!rawSnapshot) return null;
    try {
      const snap = JSON.parse(rawSnapshot) as WorkoutsOverviewData;
      const ex = snap.exercises.find((e) => e.id === exerciseId);
      if (!ex) return null;
      return buildExerciseProgressData(ex, snap.sessions);
    } catch {
      return null;
    }
  }, [exerciseId, initialData, rawSnapshot]);

  const chartSessions = useMemo(() => {
    if (!data) return [];
    const startIso = getRangeStartIso(todayIso, range);
    return [...data.sessions]
      .filter((s) => {
        if (s.topEst1Rm <= 0) return false;
        if (startIso && s.logDate < startIso) return false;
        return true;
      })
      .sort((a, b) => a.logDate.localeCompare(b.logDate));
  }, [data, range, todayIso]);

  const chartGeometry = useMemo(() => {
    if (chartSessions.length === 0) return null;

    const width = 326;
    const height = 148;
    const padLeft = 36;
    const padRight = 14;
    const padTop = 18;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = chartSessions.map((s) =>
      unitSystem === 'imperial' ? kgToLb(s.topEst1Rm, 1) : s.topEst1Rm,
    );
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(5, maxVal - minVal);
    const yMin = Math.max(0, Math.floor((minVal - span * 0.2) / 5) * 5);
    const yMax = Math.ceil((maxVal + span * 0.2) / 5) * 5;
    const ySpan = Math.max(5, yMax - yMin);

    const coords = chartSessions.map((s, idx) => {
      const val = values[idx] ?? 0;
      const x =
        chartSessions.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (chartSessions.length - 1)) * plotW;
      const y = padTop + plotH - ((val - yMin) / ySpan) * plotH;
      return {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        label: s.logDate.slice(5),
        val,
      };
    });

    const lineD = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
      .join(' ');
    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaD =
      first && last
        ? `${lineD} L ${last.x} ${padTop + plotH} L ${first.x} ${padTop + plotH} Z`
        : '';

    const yTicks = [yMax, Math.round((yMax + yMin) / 2), yMin].map((val) => ({
      val,
      y: Math.round((padTop + plotH - ((val - yMin) / ySpan) * plotH) * 10) / 10,
    }));

    const delta =
      values.length >= 2
        ? Math.round(((values[values.length - 1] ?? 0) - (values[0] ?? 0)) * 10) / 10
        : 0;

    return {
      width,
      height,
      coords,
      lineD,
      areaD,
      yTicks,
      latestVal: values[values.length - 1] ?? 0,
      delta,
      last,
      first,
    };
  }, [chartSessions, unitSystem]);

  if (!data) {
    return (
      <Card className="p-6 text-center space-y-3">
        <p className="text-base font-bold text-foreground">Exercise not found</p>
        <Link
          href="/workouts/exercises"
          className="inline-flex text-xs font-semibold text-brand-text hover:underline"
        >
          Back to Exercise Library
        </Link>
      </Card>
    );
  }

  const unitLabel = unitSystem === 'imperial' ? 'lb' : 'kg';

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex items-start gap-2.5">
        <Link
          href="/workouts/exercises"
          aria-label="Back to exercise library"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold tracking-tight text-foreground">
            {data.exercise.name}
          </h2>
          <p className="text-xs font-medium text-muted-foreground">
            {formatMuscleLabel(data.exercise.primary_muscle)} ·{' '}
            {formatEquipmentLabel(data.exercise.equipment)}
          </p>
        </div>
      </div>

      {/* Estimated 1RM Progress Card */}
      <Card className="p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-foreground">
                {data.personalRecords.bestEst1Rm > 0
                  ? formatWeight(data.personalRecords.bestEst1Rm, unitSystem)
                  : `0 ${unitLabel}`}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                Best Est. 1RM
              </span>
            </div>

            {chartGeometry && chartGeometry.delta !== 0 ? (
              <div className="mt-1 flex items-center gap-1.5">
                <span className="inline-flex items-center gap-0.5 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-brand-text">
                  <TrendingUp className="h-3 w-3" />
                  {chartGeometry.delta > 0 ? `+${chartGeometry.delta}` : chartGeometry.delta}{' '}
                  {unitLabel}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  across selected range
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Range Filter Chips */}
        <div className="flex items-center gap-2" role="tablist" aria-label="Time range">
          {RANGES.map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(r)}
                className={cn(
                  'min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95',
                  active
                    ? 'bg-emerald text-[#043927]'
                    : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {r}
              </button>
            );
          })}
        </div>

        {/* Line Chart */}
        {chartGeometry ? (
          <div className="w-full h-40">
            <svg
              aria-label="Estimated 1RM line chart"
              viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
              className="h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id="sprout1rmGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                </linearGradient>
              </defs>

              {chartGeometry.yTicks.map((t, idx) => (
                <g key={idx}>
                  <line
                    x1="34"
                    x2={chartGeometry.width}
                    y1={t.y}
                    y2={t.y}
                    stroke="currentColor"
                    className="text-border"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y={t.y + 3}
                    fontSize="10"
                    fill="currentColor"
                    className="text-muted-foreground"
                  >
                    {t.val}
                  </text>
                </g>
              ))}

              {chartGeometry.areaD ? (
                <path d={chartGeometry.areaD} fill="url(#sprout1rmGrad)" />
              ) : null}

              {chartGeometry.coords.length >= 2 ? (
                <path
                  d={chartGeometry.lineD}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {chartGeometry.coords.map((c, idx) => {
                const isLast = idx === chartGeometry.coords.length - 1;
                return isLast ? (
                  <g key={idx}>
                    <circle cx={c.x} cy={c.y} r="8" fill="#10b981" fillOpacity="0.2" />
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r="4.5"
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </g>
                ) : (
                  <circle
                    key={idx}
                    cx={c.x}
                    cy={c.y}
                    r="3.5"
                    fill="#ffffff"
                    stroke="#10b981"
                    strokeWidth="2.5"
                  />
                );
              })}

              {chartGeometry.first ? (
                <text
                  x={chartGeometry.first.x}
                  y={chartGeometry.height - 4}
                  fontSize="10"
                  textAnchor="middle"
                  fill="currentColor"
                  className="text-muted-foreground"
                >
                  {chartGeometry.first.label}
                </text>
              ) : null}
              {chartGeometry.last &&
              chartGeometry.last !== chartGeometry.first ? (
                <text
                  x={chartGeometry.last.x}
                  y={chartGeometry.height - 4}
                  fontSize="10"
                  fontWeight="600"
                  textAnchor="middle"
                  fill="currentColor"
                  className="text-brand-text"
                >
                  {chartGeometry.last.label}
                </text>
              ) : null}
            </svg>
          </div>
        ) : (
          <div className="flex h-32 items-center justify-center rounded-[14px] bg-muted/50 px-4 text-center text-xs text-muted-foreground">
            Log sets with weight and reps to see your estimated 1RM trend here.
          </div>
        )}
      </Card>

      {/* Personal Records */}
      <section aria-label="Personal records" className="space-y-3">
        <h3 className="text-base font-bold text-foreground">Personal records</h3>
        <div className="grid grid-cols-3 gap-2.5">
          <Card className="p-3.5 space-y-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-macro-carbs/15 text-macro-carbs">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <p className="text-base font-bold text-foreground">
                {data.personalRecords.heaviestWeightKg > 0
                  ? formatWeight(data.personalRecords.heaviestWeightKg, unitSystem)
                  : `0 ${unitLabel}`}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Heaviest weight
              </p>
            </div>
          </Card>

          <Card className="p-3.5 space-y-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Star className="h-4 w-4" />
            </div>
            <div>
              <p className="text-base font-bold text-foreground">
                {data.personalRecords.bestEst1Rm > 0
                  ? formatWeight(data.personalRecords.bestEst1Rm, unitSystem)
                  : `0 ${unitLabel}`}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Best 1RM</p>
            </div>
          </Card>

          <Card className="p-3.5 space-y-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-macro-carbs/15 text-macro-carbs">
              <Trophy className="h-4 w-4" />
            </div>
            <div>
              <p className="text-base font-bold text-foreground">
                {data.personalRecords.mostReps} reps
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Most reps</p>
            </div>
          </Card>
        </div>
      </section>

      {/* Instructions */}
      {data.exercise.instructions ? (
        <Card className="flex items-start gap-2.5 p-4">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
          <div className="space-y-1">
            <p className="text-xs font-bold text-foreground">Form cues</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {data.exercise.instructions}
            </p>
          </div>
        </Card>
      ) : null}

      {/* Past Sessions */}
      <section aria-label="Past sessions" className="space-y-3">
        <h3 className="text-base font-bold text-foreground">Past sessions</h3>
        {data.sessions.length === 0 ? (
          <Card className="p-5 text-center text-xs text-muted-foreground">
            No sessions logged for {data.exercise.name} yet.
          </Card>
        ) : (
          <div className="space-y-2.5">
            {data.sessions.map((entry) => (
              <Link
                key={entry.sessionId}
                href={`/workouts/summary/${entry.sessionId}`}
                className="block"
              >
                <Card className="flex items-center justify-between gap-3 p-4 hover:bg-muted/30 transition-colors">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-bold text-foreground">
                      {formatFriendlyDate(entry.logDate, todayIso)} · {entry.sessionName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.sets.length} {entry.sets.length === 1 ? 'set' : 'sets'}:{' '}
                      {entry.sets
                        .map((s) =>
                          s.duration_sec
                            ? `${Math.round(s.duration_sec / 60)} min`
                            : `${formatWeightShort(s.weight_kg, unitSystem)} × ${s.reps ?? 0}${s.is_warmup ? ' (W)' : ''}`,
                        )
                        .join(', ')}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
