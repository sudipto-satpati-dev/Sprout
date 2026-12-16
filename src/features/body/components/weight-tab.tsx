'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Info,
  Lightbulb,
  Loader2,
  Plus,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { deleteWeightLogClient, saveBodySnapshot } from '@/features/body/queries';
import type { BodyPageData } from '@/features/body/types';
import { saveWeightSnapshot } from '@/features/food/log-queries';
import type { WeightSummaryData } from '@/features/food/log-types';
import {
  computeBmi,
  computeWeeklyTrendDelta,
  computeWeightEwmaTrend,
  computeWeightGoalProgress,
  filterWeightTrendByRange,
  formatHeaderDate,
  kgToLb,
  round1,
  shiftIsoDate,
  type Goal,
  type WeightRange,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { UnitSystem, WeightLog } from '@/types';

const RANGES: { id: WeightRange; label: string }[] = [
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: 'ALL', label: 'All' },
];

interface WeightTabProps {
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  weightHistory: WeightLog[];
  startWeightKg: number | null;
  targetWeightKg: number | null;
  heightCm: number | null;
  goal: Goal | null;
  onOpenLogWeight: () => void;
}

function formatWeight(kg: number, isImperial: boolean): string {
  return isImperial ? `${kgToLb(kg, 1)} lb` : `${round1(kg)} kg`;
}

function formatWeightNumber(kg: number, isImperial: boolean): string {
  return isImperial ? `${kgToLb(kg, 1)}` : `${round1(kg)}`;
}

export function WeightTab({
  userId,
  todayIso,
  unitSystem,
  weightHistory,
  startWeightKg,
  targetWeightKg,
  heightCm,
  goal,
  onOpenLogWeight,
}: WeightTabProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';
  const unitLabel = isImperial ? 'lb' : 'kg';
  const [range, setRange] = useState<WeightRange>('1M');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<WeightLog | null>(null);

  const fullTrend = useMemo(
    () => computeWeightEwmaTrend(weightHistory),
    [weightHistory],
  );

  const visiblePoints = useMemo(
    () => filterWeightTrendByRange(fullTrend, range, todayIso),
    [fullTrend, range, todayIso],
  );

  const latestPoint = fullTrend[fullTrend.length - 1] ?? null;
  const currentRawKg = latestPoint?.raw_kg ?? startWeightKg;
  const currentTrendKg = latestPoint?.trend_kg ?? currentRawKg;
  const baselineStartKg =
    startWeightKg ?? fullTrend[0]?.raw_kg ?? currentRawKg;

  const sinceStartDeltaKg =
    currentRawKg !== null && baselineStartKg !== null
      ? round1(currentRawKg - baselineStartKg)
      : null;

  const weeklyTrendDeltaKg = useMemo(
    () => computeWeeklyTrendDelta(fullTrend, todayIso),
    [fullTrend, todayIso],
  );

  const bmiResult = useMemo(
    () =>
      currentRawKg !== null && heightCm !== null
        ? computeBmi(currentRawKg, heightCm)
        : null,
    [currentRawKg, heightCm],
  );

  const goalProgress = useMemo(
    () =>
      computeWeightGoalProgress({
        startKg: baselineStartKg,
        currentKg: currentTrendKg,
        targetKg: targetWeightKg,
        goal,
      }),
    [baselineStartKg, currentTrendKg, targetWeightKg, goal],
  );

  const chart = useMemo(() => {
    const pts = visiblePoints;
    if (pts.length === 0) return null;

    const allValues = pts.flatMap((p) => [p.raw_kg, p.trend_kg]);
    const rawMin = Math.min(...allValues);
    const rawMax = Math.max(...allValues);
    const pad = Math.max(0.6, (rawMax - rawMin) * 0.2);
    const minV = rawMin - pad;
    const maxV = rawMax + pad;
    const span = Math.max(0.5, maxV - minV);

    const width = 320;
    const height = 148;
    const left = 8;
    const right = width - 8;
    const top = 12;
    const bottom = height - 12;

    const coords = pts.map((p, idx) => {
      const x =
        pts.length === 1
          ? (left + right) / 2
          : left + (idx / (pts.length - 1)) * (right - left);
      const yRaw = bottom - ((p.raw_kg - minV) / span) * (bottom - top);
      const yTrend = bottom - ((p.trend_kg - minV) / span) * (bottom - top);
      return {
        date: p.log_date,
        x: Math.round(x * 10) / 10,
        yRaw: Math.round(yRaw * 10) / 10,
        yTrend: Math.round(yTrend * 10) / 10,
      };
    });

    const trendPath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.yTrend}`)
      .join(' ');
    const areaPath =
      coords.length >= 2
        ? `${trendPath} L ${coords[coords.length - 1]!.x} ${bottom} L ${coords[0]!.x} ${bottom} Z`
        : '';

    const yTicks = [maxV, (minV + maxV) / 2, minV].map((kgVal, i) => ({
      y: top + (i / 2) * (bottom - top),
      label: `${formatWeightNumber(kgVal, isImperial)} ${unitLabel}`,
    }));

    const firstDate = pts[0]?.log_date ?? '';
    const midDate = pts[Math.floor(pts.length / 2)]?.log_date ?? '';
    const lastDate = pts[pts.length - 1]?.log_date ?? '';

    return {
      width,
      height,
      coords,
      trendPath,
      areaPath,
      yTicks,
      xLabels: [
        formatHeaderDate(firstDate).replace(/^[A-Za-z]+,\s*/, ''),
        pts.length >= 3
          ? formatHeaderDate(midDate).replace(/^[A-Za-z]+,\s*/, '')
          : '',
        lastDate === todayIso
          ? 'Today'
          : formatHeaderDate(lastDate).replace(/^[A-Za-z]+,\s*/, ''),
      ],
    };
  }, [visiblePoints, isImperial, unitLabel, todayIso]);

  async function handleDeleteWeight(id: string) {
    setDeletingId(id);
    const bodyKey = ['body', userId];
    const weightKey = ['weight', userId];
    const prevBody = queryClient.getQueryData<BodyPageData>(bodyKey);
    const prevWeight = queryClient.getQueryData<WeightSummaryData>(weightKey);

    try {
      await deleteWeightLogClient(userId, id);

      if (prevBody) {
        const nextWeights = prevBody.weightHistory.filter((w) => w.id !== id);
        const nextBody: BodyPageData = { ...prevBody, weightHistory: nextWeights };
        queryClient.setQueryData(bodyKey, nextBody);
        saveBodySnapshot(userId, nextBody);

        const desc = [...nextWeights].reverse();
        const sevenDaysAgo = shiftIsoDate(todayIso, -7);
        const nextSummary: WeightSummaryData = {
          latest: desc[0] ?? null,
          previousWeek:
            desc.find((w) => w.log_date <= sevenDaysAgo) ??
            (desc.length > 1 ? (desc[desc.length - 1] ?? null) : null),
          history: nextWeights,
        };
        queryClient.setQueryData(weightKey, nextSummary);
        saveWeightSnapshot(userId, nextSummary);
      }

      void queryClient.invalidateQueries({ queryKey: bodyKey });
      void queryClient.invalidateQueries({ queryKey: weightKey });
    } catch {
      if (prevBody) {
        queryClient.setQueryData(bodyKey, prevBody);
        saveBodySnapshot(userId, prevBody);
      }
      if (prevWeight) {
        queryClient.setQueryData(weightKey, prevWeight);
        saveWeightSnapshot(userId, prevWeight);
      }
    } finally {
      setDeletingId(null);
    }
  }

  const recentDescending = useMemo(
    () => [...weightHistory].reverse().slice(0, 10),
    [weightHistory],
  );

  return (
    <div className="space-y-3.5">
      {/* Current weight hero card */}
      <Card className="p-5 text-center space-y-2.5">
        <p className="text-xs font-medium text-muted-foreground">Current weight</p>
        {currentRawKg !== null ? (
          <>
            <div className="flex items-baseline justify-center gap-1.5">
              <span className="text-4xl font-bold tracking-tight text-foreground">
                {formatWeightNumber(currentRawKg, isImperial)}
              </span>
              <span className="text-base font-semibold text-muted-foreground">
                {unitLabel}
              </span>
            </div>

            {sinceStartDeltaKg !== null ? (
              <div className="flex justify-center">
                <Badge variant="emerald" className="gap-1 px-3 py-1 text-xs">
                  {sinceStartDeltaKg < 0 ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : sinceStartDeltaKg > 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <Scale className="h-3.5 w-3.5" />
                  )}
                  {sinceStartDeltaKg === 0
                    ? 'steady since start'
                    : `${sinceStartDeltaKg < 0 ? 'down' : 'up'} ${formatWeight(
                        Math.abs(sinceStartDeltaKg),
                        isImperial,
                      )} since start`}
                </Badge>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
              {currentTrendKg !== null ? (
                <span>
                  EWMA trend:{' '}
                  <strong className="font-semibold text-foreground">
                    {formatWeight(currentTrendKg, isImperial)}
                  </strong>
                </span>
              ) : null}
              {weeklyTrendDeltaKg !== null ? (
                <span>
                  7-day trend:{' '}
                  <strong className="font-semibold text-foreground">
                    {weeklyTrendDeltaKg > 0 ? '+' : ''}
                    {formatWeight(weeklyTrendDeltaKg, isImperial)}
                  </strong>
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <div className="py-2 space-y-1">
            <p className="text-xl font-bold text-foreground">No weigh-ins yet</p>
            <p className="text-xs text-muted-foreground">
              Log your first weight to start tracking your smooth trend.
            </p>
          </div>
        )}
      </Card>

      {/* Weight Trend Chart Card */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-foreground">Weight trend</h2>
            <p className="text-[11px] text-muted-foreground">
              Smooth EWMA line over daily weigh-ins
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Weight chart range"
            className="inline-flex rounded-full bg-muted p-0.5"
          >
            {RANGES.map((item) => {
              const active = range === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(item.id)}
                  className={cn(
                    'min-h-[30px] rounded-full px-2.5 text-xs font-semibold transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {chart ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="flex flex-col justify-between py-2 text-[10px] font-medium text-muted-foreground shrink-0">
                {chart.yTicks.map((t, i) => (
                  <span key={i}>{t.label}</span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <svg
                  viewBox={`0 0 ${chart.width} ${chart.height}`}
                  className="h-36 w-full overflow-visible"
                  role="img"
                  aria-label="Weight trend chart with daily points and EWMA line"
                >
                  <defs>
                    <linearGradient id="sproutWeightFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--emerald)" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="var(--emerald)" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {chart.yTicks.map((t, i) => (
                    <line
                      key={i}
                      x1="0"
                      x2={chart.width}
                      y1={t.y}
                      y2={t.y}
                      stroke="currentColor"
                      strokeDasharray="3 4"
                      className="text-border"
                    />
                  ))}

                  {chart.areaPath ? (
                    <path d={chart.areaPath} fill="url(#sproutWeightFill)" />
                  ) : null}

                  {chart.coords.length >= 2 ? (
                    <path
                      d={chart.trendPath}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-emerald"
                    />
                  ) : null}

                  {chart.coords.map((c) => (
                    <g key={c.date}>
                      <circle
                        cx={c.x}
                        cy={c.yRaw}
                        r="3"
                        fill="currentColor"
                        className="text-muted-foreground/55"
                      />
                    </g>
                  ))}

                  {chart.coords.length > 0 ? (
                    <circle
                      cx={chart.coords[chart.coords.length - 1]!.x}
                      cy={chart.coords[chart.coords.length - 1]!.yTrend}
                      r="4.5"
                      fill="currentColor"
                      stroke="var(--card)"
                      strokeWidth="2"
                      className="text-emerald"
                    />
                  ) : null}
                </svg>
              </div>
            </div>

            <div className="flex items-center justify-between pl-10 text-[11px] text-muted-foreground">
              <span>{chart.xLabels[0]}</span>
              <span>{chart.xLabels[1]}</span>
              <span>{chart.xLabels[2]}</span>
            </div>

            <div className="flex items-center justify-end gap-4 pt-1 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-muted-foreground/60" />
                Daily weigh-in
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 rounded-full bg-emerald" />
                EWMA trend
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-[16px] bg-muted/50 px-4 py-8 text-center text-xs text-muted-foreground">
            Log at least one weigh-in in this timeframe to view your trend chart.
          </div>
        )}
      </Card>

      {/* Goal Progress Card */}
      {goalProgress && targetWeightKg !== null && baselineStartKg !== null && currentRawKg !== null ? (
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground">Goal progress</h2>
            <span className="text-xs font-bold text-brand-text">
              {goalProgress.isReached
                ? 'Goal reached!'
                : `${goalProgress.progressPct}% there`}
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald transition-all duration-300"
              style={{ width: `${goalProgress.progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs">
            <div>
              <p className="text-[11px] text-muted-foreground">Start</p>
              <p className="font-bold text-foreground">
                {formatWeight(baselineStartKg, isImperial)}
              </p>
            </div>
            <div className="text-center">
              <p className="text-[11px] text-muted-foreground">Trend now</p>
              <p className="font-bold text-brand-text">
                {formatWeight(currentTrendKg ?? currentRawKg, isImperial)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-muted-foreground">Goal</p>
              <p className="font-bold text-foreground">
                {formatWeight(targetWeightKg, isImperial)}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Primary Log Weight CTA */}
      <Button
        type="button"
        onClick={onOpenLogWeight}
        className="w-full fab-shadow"
      >
        <Plus className="h-4 w-4" />
        Log weight
      </Button>

      {/* BMI & Tip Cards */}
      {bmiResult ? (
        <Card className="flex items-start gap-3 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Info className="h-4 w-4" />
          </div>
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-foreground">
              BMI {bmiResult.bmi} · {bmiResult.label}
            </p>
            <p className="text-muted-foreground leading-relaxed">
              BMI is a general height-to-weight estimate and doesn&apos;t distinguish muscle
              from body fat.
            </p>
          </div>
        </Card>
      ) : null}

      <Card className="flex items-start gap-3 bg-muted/40 p-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
          <Lightbulb className="h-4 w-4" />
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Weigh in at the same time each morning, and focus on the smooth trend rather than
          day-to-day water fluctuations.
        </p>
      </Card>

      {/* Recent weigh-ins */}
      {recentDescending.length > 0 ? (
        <Card className="p-4 space-y-2.5">
          <h2 className="text-sm font-bold text-foreground">Recent weigh-ins</h2>
          <div className="divide-y divide-border/60">
            {recentDescending.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {formatWeight(entry.weight_kg, isImperial)}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {formatHeaderDate(entry.log_date)}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deletingId === entry.id}
                  onClick={() => setPendingDeleteEntry(entry)}
                  aria-label={`Delete weigh-in on ${entry.log_date}`}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                >
                  {deletingId === entry.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDeleteEntry)}
        title="Delete weigh-in?"
        description={
          pendingDeleteEntry
            ? `Remove ${formatWeight(pendingDeleteEntry.weight_kg, isImperial)} logged on ${formatHeaderDate(pendingDeleteEntry.log_date)}?`
            : ''
        }
        confirmLabel="Delete"
        loadingLabel="Deleting..."
        loading={Boolean(deletingId)}
        onConfirm={async () => {
          if (!pendingDeleteEntry) return;
          const id = pendingDeleteEntry.id;
          setPendingDeleteEntry(null);
          await handleDeleteWeight(id);
        }}
        onClose={() => setPendingDeleteEntry(null)}
      />
    </div>
  );
}
