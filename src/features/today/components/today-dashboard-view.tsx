'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  Droplets,
  EyeOff,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  addWaterLogWithOffline,
  getDiaryDayClient,
  getWaterDayClient,
  getWeightSummaryClient,
  saveWaterSnapshot,
} from '@/features/food/log-queries';
import type {
  DiaryDayData,
  WaterDayData,
  WeightSummaryData,
} from '@/features/food/log-types';
import { WeightQuickLogSheet } from '@/features/today/components/weight-quick-log-sheet';
import {
  formatHeaderDate,
  getGreetingForTimezone,
  kgToLb,
  mlToFlOz,
  round1,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { MealEnum, UnitSystem } from '@/types';

const RING_RADIUS = 56;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const MEAL_ROWS: { id: MealEnum; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
];

interface TodayDashboardViewProps {
  userId: string;
  greetingName: string;
  timezone: string;
  todayIso: string;
  unitSystem: UnitSystem;
  hideCalories: boolean;
  targets: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    waterMl: number;
  };
  fallbackStartWeightKg: number | null;
  initialDiary: DiaryDayData;
  initialWater: WaterDayData;
  initialWeight: WeightSummaryData;
}

function formatWaterShort(ml: number, isImperial: boolean): string {
  if (isImperial) {
    return `${mlToFlOz(ml)} oz`;
  }
  return `${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
}

export function TodayDashboardView({
  userId,
  greetingName,
  timezone,
  todayIso,
  unitSystem,
  hideCalories,
  targets,
  fallbackStartWeightKg,
  initialDiary,
  initialWater,
  initialWeight,
}: TodayDashboardViewProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);

  const diaryQuery = useQuery({
    queryKey: ['diary', userId, todayIso],
    queryFn: () => getDiaryDayClient(userId, todayIso),
    initialData: initialDiary,
    staleTime: 30 * 1000,
  });

  const waterQuery = useQuery({
    queryKey: ['water', userId, todayIso],
    queryFn: () => getWaterDayClient(userId, todayIso, targets.waterMl),
    initialData: initialWater,
    staleTime: 30 * 1000,
  });

  const weightQuery = useQuery({
    queryKey: ['weight', userId],
    queryFn: () => getWeightSummaryClient(userId, todayIso),
    initialData: initialWeight,
    staleTime: 30 * 1000,
  });

  const diary = diaryQuery.data ?? initialDiary;
  const water = waterQuery.data ?? initialWater;
  const weight = weightQuery.data ?? initialWeight;

  const eatenKcal = Math.round(diary.totals.kcal);
  const targetKcal = Math.max(1, targets.kcal);
  const remainingKcal = targetKcal - eatenKcal;
  const ringProgress = Math.min(1, Math.max(0, eatenKcal / targetKcal));
  const ringOffset = RING_CIRCUMFERENCE * (1 - ringProgress);

  const latestWeightKg = weight.latest?.weight_kg ?? fallbackStartWeightKg;
  const weightDeltaKg =
    weight.latest && weight.previousWeek
      ? round1(weight.latest.weight_kg - weight.previousWeek.weight_kg)
      : null;

  const sparklinePath = useMemo(() => {
    const pts = weight.history.slice(-10);
    if (pts.length < 2) return null;
    const min = Math.min(...pts.map((p) => p.weight_kg));
    const max = Math.max(...pts.map((p) => p.weight_kg));
    const span = Math.max(0.5, max - min);
    const width = 120;
    const height = 28;

    const coords = pts.map((p, idx) => {
      const x = (idx / (pts.length - 1)) * (width - 8) + 4;
      const y = height - 4 - ((p.weight_kg - min) / span) * (height - 8);
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    });

    const d = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const last = coords[coords.length - 1];
    if (!last) return null;
    return { d, last };
  }, [weight.history]);

  async function handleQuickAddWater() {
    const amountMl = 250;
    const id = generateUuid();
    const createdAt = new Date().toISOString();
    const queryKey = ['water', userId, todayIso];
    const previous = queryClient.getQueryData<WaterDayData>(queryKey) ?? water;

    const nextTotal = previous.totalMl + amountMl;
    const optimistic: WaterDayData = {
      ...previous,
      totalMl: nextTotal,
      logs: [
        {
          id,
          user_id: userId,
          log_date: todayIso,
          amount_ml: amountMl,
          created_at: createdAt,
        },
        ...previous.logs,
      ],
      weeklyTotals: previous.weeklyTotals.map((d) =>
        d.date === todayIso ? { ...d, totalMl: nextTotal } : d,
      ),
    };

    queryClient.setQueryData(queryKey, optimistic);
    saveWaterSnapshot(userId, todayIso, optimistic);

    try {
      const { queued } = await addWaterLogWithOffline(userId, {
        id,
        logDate: todayIso,
        amountMl,
      });
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveWaterSnapshot(userId, todayIso, previous);
    }
  }

  const greeting = getGreetingForTimezone(timezone);
  const headerDate = formatHeaderDate(todayIso);
  const totalLoggedItems = MEAL_ROWS.reduce(
    (sum, m) => sum + diary.meals[m.id].items.length,
    0,
  );

  return (
    <div className="space-y-4">
      {/* Greeting Row */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {greeting}, {greetingName}
          </h2>
          <p className="text-xs font-medium text-muted-foreground">{headerDate}</p>
        </div>

        <Link
          href="/food"
          className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-primary-soft px-3 text-xs font-semibold text-brand-text hover:bg-emerald/20"
        >
          Diary
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Daily Nutrition Card */}
      <Card className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Daily Nutrition</p>
            {hideCalories ? (
              <p className="mt-0.5 text-lg font-bold text-foreground">
                {totalLoggedItems} {totalLoggedItems === 1 ? 'item' : 'items'} logged
              </p>
            ) : (
              <p className="mt-0.5 text-lg font-bold tracking-tight text-foreground">
                {eatenKcal.toLocaleString()} eaten
              </p>
            )}
          </div>

          {!hideCalories ? (
            <Link href="/settings/goals">
              <Badge variant="emerald">Goal {targetKcal.toLocaleString()} kcal</Badge>
            </Link>
          ) : (
            <Badge variant="outline">
              <EyeOff className="h-3 w-3" />
              Calories hidden
            </Badge>
          )}
        </div>

        {/* SVG Calorie Ring */}
        {hideCalories ? (
          <div className="flex items-center gap-3 rounded-[16px] bg-muted/60 px-4 py-4 text-sm text-muted-foreground">
            <EyeOff className="h-5 w-5 shrink-0 text-brand-text" />
            <span>Focusing on steady nourishment and macro balance today.</span>
          </div>
        ) : (
          <div className="flex justify-center py-1">
            <div className="relative flex h-36 w-36 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 140 140">
                <circle
                  cx="70"
                  cy="70"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="13"
                  className="text-muted"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="13"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  className={cn(
                    'transition-all duration-500',
                    remainingKcal >= 0 ? 'text-emerald' : 'text-macro-carbs',
                  )}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tracking-tight text-foreground">
                  {Math.abs(remainingKcal).toLocaleString()}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">
                  {remainingKcal >= 0 ? 'kcal left' : 'kcal over'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Macro Bars */}
        <div className="grid grid-cols-3 gap-3 border-t border-border/60 pt-3">
          {[
            {
              label: 'Protein',
              value: diary.totals.protein_g,
              target: targets.protein,
              barClass: 'bg-macro-protein',
            },
            {
              label: 'Carbs',
              value: diary.totals.carbs_g,
              target: targets.carbs,
              barClass: 'bg-macro-carbs',
            },
            {
              label: 'Fat',
              value: diary.totals.fat_g,
              target: targets.fat,
              barClass: 'bg-macro-fat',
            },
          ].map((m) => {
            const pct = m.target > 0 ? Math.min(100, (m.value / m.target) * 100) : 0;
            return (
              <div key={m.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{m.label}</span>
                  <span className="font-bold text-foreground">
                    {Math.round(m.value)}g
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-300',
                      m.barClass,
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">of {m.target}g</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Water & Weight 2-Column Bento Row */}
      <div className="grid grid-cols-2 gap-3">
        {/* Water Card */}
        <Card className="flex flex-col justify-between p-4 space-y-3">
          <Link href="/water" className="block space-y-1 group">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground group-hover:text-sky-700 dark:group-hover:text-sky">
                Water
              </span>
              <Droplets className="h-4 w-4 text-sky" />
            </div>

            <p className="text-lg font-bold tracking-tight text-foreground">
              {formatWaterShort(water.totalMl, isImperial)} /{' '}
              {formatWaterShort(targets.waterMl, isImperial)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {water.totalMl >= targets.waterMl ? 'Goal reached!' : 'Small steps count'}
            </p>
          </Link>

          <button
            type="button"
            onClick={() => void handleQuickAddWater()}
            className="min-h-[40px] w-full rounded-full bg-sky-soft px-3 text-xs font-bold text-sky-800 dark:text-sky hover:opacity-90 active:scale-95 transition-all"
          >
            +{isImperial ? `${mlToFlOz(250)} fl oz` : '250 ml'}
          </button>
        </Card>

        {/* Weight Card */}
        <Card className="flex flex-col justify-between p-4 space-y-2">
          <button
            type="button"
            onClick={() => setWeightSheetOpen(true)}
            className="flex flex-1 flex-col justify-between text-left"
          >
            <div className="flex w-full items-center justify-between">
              <span className="text-sm font-semibold text-foreground">Weight</span>
              {weightDeltaKg !== null && weightDeltaKg < 0 ? (
                <TrendingDown className="h-4 w-4 text-emerald" />
              ) : weightDeltaKg !== null && weightDeltaKg > 0 ? (
                <TrendingUp className="h-4 w-4 text-macro-carbs" />
              ) : (
                <Scale className="h-4 w-4 text-brand-text" />
              )}
            </div>

            <div className="mt-1">
              <p className="text-lg font-bold tracking-tight text-foreground">
                {latestWeightKg !== null
                  ? isImperial
                    ? `${kgToLb(latestWeightKg, 1)} lb`
                    : `${round1(latestWeightKg)} kg`
                  : 'Log weight'}
              </p>
              <p className="text-[11px] font-medium text-brand-text">
                {weightDeltaKg !== null
                  ? weightDeltaKg === 0
                    ? 'Steady this week'
                    : `${weightDeltaKg < 0 ? 'down' : 'up'} ${
                        isImperial
                          ? `${kgToLb(Math.abs(weightDeltaKg), 1)} lb`
                          : `${Math.abs(weightDeltaKg)} kg`
                      } this week`
                  : 'Tap to log today'}
              </p>
            </div>

            {sparklinePath ? (
              <svg
                viewBox="0 0 120 28"
                className="mt-2 h-7 w-full overflow-visible"
                aria-hidden="true"
              >
                <path
                  d={sparklinePath.d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-emerald"
                />
                <circle
                  cx={sparklinePath.last.x}
                  cy={sparklinePath.last.y}
                  r="3.2"
                  fill="currentColor"
                  className="text-emerald"
                />
              </svg>
            ) : (
              <div className="mt-2 h-7 flex items-center text-[11px] text-muted-foreground">
                Tap to record weigh-in
              </div>
            )}
          </button>
        </Card>
      </div>

      {/* Today's Meals Quick Card */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Utensils className="h-4 w-4 text-brand-text" />
            <h3 className="text-base font-bold text-foreground">Today&apos;s meals</h3>
          </div>
          <Button asChild variant="secondary" size="sm" className="min-h-[36px] h-9 px-3">
            <Link href={`/food/add?date=${todayIso}`}>
              <Plus className="h-3.5 w-3.5" />
              Log food
            </Link>
          </Button>
        </div>

        <div className="divide-y divide-border/60">
          {MEAL_ROWS.map(({ id, label }) => {
            const mealGroup = diary.meals[id];
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
              >
                <Link
                  href={`/food?date=${todayIso}`}
                  className="min-w-0 flex-1 hover:opacity-80"
                >
                  <p className="text-sm font-semibold text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {mealGroup.items.length === 0
                      ? 'Not logged yet'
                      : mealGroup.items.map((i) => i.name).join(', ')}
                  </p>
                </Link>

                <div className="flex items-center gap-2 shrink-0">
                  {!hideCalories && mealGroup.items.length > 0 ? (
                    <span className="text-xs font-bold text-foreground">
                      {Math.round(mealGroup.totals.kcal)} kcal
                    </span>
                  ) : null}
                  <Link
                    href={`/food/add?meal=${id}&date=${todayIso}`}
                    aria-label={`Add food to ${label}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-brand-text hover:bg-emerald/20"
                  >
                    <Plus className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <WeightQuickLogSheet
        open={weightSheetOpen}
        onOpenChange={setWeightSheetOpen}
        userId={userId}
        todayIso={todayIso}
        unitSystem={unitSystem}
        initialWeightKg={latestWeightKg}
      />
    </div>
  );
}
