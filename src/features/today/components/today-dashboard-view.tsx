'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChefHat,
  ChevronRight,
  Droplets,
  Dumbbell,
  EyeOff,
  Flame,
  Moon,
  Play,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Utensils,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckInSheet } from '@/features/checkins/components/checkin-sheet';
import { getCheckinsOverviewClient } from '@/features/checkins/queries';
import type { CheckinsOverviewData } from '@/features/checkins/types';
import type { CookOverviewData } from '@/features/cook/types';
import { computeNextSuggestedTemplate } from '@/features/workouts/normalizers';
import { getWorkoutsOverviewClient } from '@/features/workouts/queries';
import type { WorkoutsOverviewData } from '@/features/workouts/types';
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
import {
  deleteHabitLogWithOffline,
  getHabitsOverviewClient,
  saveHabitsSnapshot,
  upsertHabitLogWithOffline,
} from '@/features/habits/queries';
import type { HabitsOverviewData } from '@/features/habits/types';
import { WeightQuickLogSheet } from '@/features/today/components/weight-quick-log-sheet';
import {
  computeCheckinCorrelations,
  computeHabitStreak,
  computeOverallHabitStreak,
  computeWeeklyTrendDelta,
  computeWeightEwmaTrend,
  formatHeaderDate,
  getGreetingForTimezone,
  isHabitLogCompleted,
  kgToLb,
  mlToFlOz,
  round1,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { Habit, HabitLog, MealEnum, UnitSystem } from '@/types';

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
  initialHabits: HabitsOverviewData;
  initialCheckins: CheckinsOverviewData;
  initialWorkouts: WorkoutsOverviewData;
  initialCook?: CookOverviewData;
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
  initialHabits,
  initialCheckins,
  initialWorkouts,
  initialCook,
}: TodayDashboardViewProps) {
  const queryClient = useQueryClient();
  const isImperial = unitSystem === 'imperial';
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [checkinSheetOpen, setCheckinSheetOpen] = useState(false);
  const [addingWater, setAddingWater] = useState(false);
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);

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

  const habitsQuery = useQuery({
    queryKey: ['habits', userId],
    queryFn: () => getHabitsOverviewClient(userId, todayIso),
    initialData: initialHabits,
    staleTime: 30 * 1000,
  });

  const checkinsQuery = useQuery({
    queryKey: ['checkins', userId],
    queryFn: () => getCheckinsOverviewClient(userId, todayIso),
    initialData: initialCheckins,
    staleTime: 30 * 1000,
  });

  const workoutsQuery = useQuery({
    queryKey: ['workouts', userId],
    queryFn: () => getWorkoutsOverviewClient(userId, todayIso, fallbackStartWeightKg),
    initialData: initialWorkouts,
    staleTime: 30 * 1000,
  });

  const diary = diaryQuery.data ?? initialDiary;
  const water = waterQuery.data ?? initialWater;
  const weight = weightQuery.data ?? initialWeight;
  const habitsData = habitsQuery.data ?? initialHabits;
  const checkinsData = checkinsQuery.data ?? initialCheckins;
  const workoutsData = workoutsQuery.data ?? initialWorkouts;

  const todayWorkouts = useMemo(
    () => workoutsData.sessions.filter((s) => s.log_date === todayIso),
    [workoutsData.sessions, todayIso],
  );
  const burnedKcalToday = useMemo(
    () => todayWorkouts.reduce((sum, s) => sum + (s.est_kcal_burned ?? 0), 0),
    [todayWorkouts],
  );
  const nextWorkoutTemplate = useMemo(
    () => computeNextSuggestedTemplate(workoutsData.templates, workoutsData.sessions),
    [workoutsData.templates, workoutsData.sessions],
  );

  const eatenKcal = Math.round(diary.totals.kcal);
  const targetKcal = Math.max(1, targets.kcal);
  const remainingKcal = targetKcal - eatenKcal;
  const ringProgress = Math.min(1, Math.max(0, eatenKcal / targetKcal));
  const ringOffset = RING_CIRCUMFERENCE * (1 - ringProgress);

  const ewmaPoints = useMemo(
    () => computeWeightEwmaTrend(weight.history),
    [weight.history],
  );
  const latestWeightKg = weight.latest?.weight_kg ?? fallbackStartWeightKg;
  const weightDeltaKg = useMemo(
    () => computeWeeklyTrendDelta(ewmaPoints, todayIso),
    [ewmaPoints, todayIso],
  );

  const protectedSet = useMemo(
    () => new Set(habitsData.protectedDates),
    [habitsData.protectedDates],
  );

  const logsByHabitId = useMemo(() => {
    const map = new Map<string, HabitLog[]>();
    for (const l of habitsData.logs) {
      const list = map.get(l.habit_id) ?? [];
      list.push(l);
      map.set(l.habit_id, list);
    }
    return map;
  }, [habitsData.logs]);

  const overallHabitStreak = useMemo(
    () =>
      computeOverallHabitStreak(habitsData.habits, logsByHabitId, {
        todayIso,
        timezone,
        protectedDates: protectedSet,
      }),
    [habitsData.habits, logsByHabitId, todayIso, timezone, protectedSet],
  );

  const todayHabitsSummary = useMemo(() => {
    const items = habitsData.habits.map((habit) => {
      const logs = logsByHabitId.get(habit.id) ?? [];
      const streak = computeHabitStreak(habit, logs, {
        todayIso,
        timezone,
        protectedDates: protectedSet,
      });
      const todayLog = logs.find((l) => l.log_date === todayIso) ?? null;
      return { habit, streak, todayLog };
    });
    const doneCount = items.filter((i) => i.streak.completedToday).length;
    return { items, doneCount };
  }, [habitsData.habits, logsByHabitId, todayIso, timezone, protectedSet]);

  const correlations = useMemo(
    () => computeCheckinCorrelations(checkinsData.history),
    [checkinsData.history],
  );

  async function toggleTodayBooleanHabit(habit: Habit, existingLog: HabitLog | null) {
    if (busyHabitId === habit.id) return;
    setBusyHabitId(habit.id);
    const queryKey = ['habits', userId];
    const previous = queryClient.getQueryData<HabitsOverviewData>(queryKey) ?? habitsData;
    const isDone = isHabitLogCompleted(habit, existingLog ?? undefined);

    if (isDone) {
      const optimistic: HabitsOverviewData = {
        ...previous,
        logs: previous.logs.filter(
          (l) => !(l.habit_id === habit.id && l.log_date === todayIso),
        ),
      };
      queryClient.setQueryData(queryKey, optimistic);
      saveHabitsSnapshot(userId, optimistic);
      try {
        const { queued } = await deleteHabitLogWithOffline(userId, habit.id, todayIso);
        if (!queued) void queryClient.invalidateQueries({ queryKey });
      } catch {
        queryClient.setQueryData(queryKey, previous);
        saveHabitsSnapshot(userId, previous);
      } finally {
        setBusyHabitId(null);
      }
      return;
    }

    const logId = existingLog?.id ?? generateUuid();
    const newLog: HabitLog = {
      id: logId,
      habit_id: habit.id,
      user_id: userId,
      log_date: todayIso,
      value: 1,
      status: 'done',
      created_at: new Date().toISOString(),
    };
    const optimistic: HabitsOverviewData = {
      ...previous,
      logs: [
        newLog,
        ...previous.logs.filter(
          (l) => !(l.habit_id === habit.id && l.log_date === todayIso),
        ),
      ],
    };
    queryClient.setQueryData(queryKey, optimistic);
    saveHabitsSnapshot(userId, optimistic);

    try {
      const { queued } = await upsertHabitLogWithOffline(userId, {
        id: logId,
        habitId: habit.id,
        logDate: todayIso,
        value: 1,
        status: 'done',
      });
      if (!queued) void queryClient.invalidateQueries({ queryKey });
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveHabitsSnapshot(userId, previous);
    } finally {
      setBusyHabitId(null);
    }
  }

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
    if (addingWater) return;
    setAddingWater(true);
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
    } finally {
      setAddingWater(false);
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

        <div className="flex items-center gap-2">
          <Link
            href="/habits"
            aria-label={`Habit streak: ${overallHabitStreak} days`}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-coral/15 px-3 text-xs font-bold text-rose-700 dark:text-coral hover:opacity-90"
          >
            <Flame className="h-3.5 w-3.5" />
            {overallHabitStreak}
          </Link>

          <Link
            href="/food"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-primary-soft px-3 text-xs font-semibold text-brand-text hover:bg-emerald/20"
          >
            Diary
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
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
                {burnedKcalToday > 0 ? (
                  <span className="ml-2 text-xs font-semibold text-macro-carbs">
                    · {burnedKcalToday} burned
                  </span>
                ) : null}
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
            disabled={addingWater}
            onClick={() => void handleQuickAddWater()}
            className="min-h-[40px] w-full rounded-full bg-sky-soft px-3 text-xs font-bold text-sky-800 dark:text-sky hover:opacity-90 active:scale-95 transition-all disabled:opacity-60"
          >
            {addingWater
              ? 'Adding...'
              : `+${isImperial ? `${mlToFlOz(250)} fl oz` : '250 ml'}`}
          </button>
        </Card>

        {/* Weight Card */}
        <Card className="flex flex-col justify-between p-4 space-y-2">
          <div className="flex w-full items-center justify-between">
            <Link
              href="/body"
              className="text-sm font-semibold text-foreground hover:text-brand-text"
            >
              Weight
            </Link>
            <Link
              href="/body"
              aria-label="Open Weight & Body details"
              className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-muted"
            >
              {weightDeltaKg !== null && weightDeltaKg < 0 ? (
                <TrendingDown className="h-4 w-4 text-emerald" />
              ) : weightDeltaKg !== null && weightDeltaKg > 0 ? (
                <TrendingUp className="h-4 w-4 text-macro-carbs" />
              ) : (
                <Scale className="h-4 w-4 text-brand-text" />
              )}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setWeightSheetOpen(true)}
            className="flex flex-1 flex-col justify-between text-left"
          >
            <div className="mt-0.5">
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

          <Link
            href="/body"
            className="inline-flex items-center justify-between pt-1 text-[11px] font-semibold text-muted-foreground hover:text-brand-text"
          >
            <span>Trend &amp; body</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </div>

      {/* Today's Habits Checklist */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">Today&apos;s habits</h3>
          <Link
            href="/habits"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-text hover:underline"
          >
            {todayHabitsSummary.items.length > 0
              ? `${todayHabitsSummary.doneCount} of ${todayHabitsSummary.items.length} done`
              : 'Add habits'}
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {todayHabitsSummary.items.length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-[14px] bg-muted/50 px-3.5 py-3">
            <p className="text-xs text-muted-foreground">
              Track daily habits with gentle rest-day protection.
            </p>
            <Button asChild variant="secondary" size="sm" className="h-9 shrink-0">
              <Link href="/habits">Set up</Link>
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {todayHabitsSummary.items.slice(0, 4).map(({ habit, streak, todayLog }) => {
              const isDone = streak.completedToday;
              const isProtected = streak.protectedToday;
              const isNumeric = habit.kind === 'numeric' && habit.target_value;

              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isNumeric ? (
                      <Link
                        href="/habits"
                        aria-label={`Update ${habit.name}`}
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                          isDone
                            ? 'border-emerald bg-emerald text-[#043927]'
                            : isProtected
                              ? 'border-sky bg-sky-soft text-sky-700 dark:text-sky'
                              : 'border-border bg-background text-muted-foreground',
                        )}
                      >
                        {isDone ? (
                          <Check className="h-4 w-4" strokeWidth={2.5} />
                        ) : isProtected ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={busyHabitId === habit.id}
                        onClick={() => void toggleTodayBooleanHabit(habit, todayLog)}
                        aria-label={
                          isDone ? `Uncheck ${habit.name}` : `Complete ${habit.name}`
                        }
                        aria-pressed={isDone}
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-95 disabled:opacity-60',
                          isDone
                            ? 'border-emerald bg-emerald text-[#043927]'
                            : isProtected
                              ? 'border-sky bg-sky-soft text-sky-700 dark:text-sky'
                              : 'border-border bg-background text-transparent hover:border-emerald',
                        )}
                      >
                        {isDone ? (
                          <Check className="h-4 w-4" strokeWidth={2.5} />
                        ) : isProtected ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : null}
                      </button>
                    )}

                    <Link
                      href={`/habits/${habit.id}`}
                      className="min-w-0 flex-1 hover:opacity-80"
                    >
                      <p className="truncate text-sm font-medium text-foreground">
                        {habit.name}
                      </p>
                      {isNumeric ? (
                        <p className="text-[11px] text-muted-foreground">
                          {Number(todayLog?.value ?? 0).toLocaleString()} /{' '}
                          {habit.target_value?.toLocaleString()} {habit.unit ?? ''}
                        </p>
                      ) : null}
                    </Link>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-coral/15 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:text-coral">
                    <Flame className="h-3 w-3" />
                    {streak.currentStreak}d
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Daily Sleep & Mood Check-in Card */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Moon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Sleep &amp; mood check-in
              </h3>
              <p className="text-xs text-muted-foreground">
                {checkinsData.todayCheckin
                  ? [
                      checkinsData.todayCheckin.sleep_hours !== null
                        ? `${checkinsData.todayCheckin.sleep_hours}h sleep`
                        : null,
                      checkinsData.todayCheckin.mood !== null
                        ? `Mood ${checkinsData.todayCheckin.mood}/5`
                        : null,
                      checkinsData.todayCheckin.energy !== null
                        ? `Energy ${checkinsData.todayCheckin.energy}/5`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Checked in today'
                  : 'How are you feeling today?'}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCheckinSheetOpen(true)}
            className="h-9 shrink-0"
          >
            {checkinsData.todayCheckin ? 'Update' : 'Check in'}
          </Button>
        </div>

        {correlations.ready && correlations.insights[0] ? (
          <div className="flex items-start gap-2 rounded-[14px] bg-primary-soft/60 px-3 py-2 text-xs text-foreground">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-text" />
            <span>{correlations.insights[0].title}</span>
          </div>
        ) : null}
      </Card>

      {/* Today's Workout Card */}
      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Dumbbell className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-foreground">Today&apos;s workout</h3>
              {todayWorkouts.length > 0 && todayWorkouts[0] ? (
                <p className="truncate text-xs text-muted-foreground">
                  {todayWorkouts[0].name} ·{' '}
                  {Math.max(1, Math.round(todayWorkouts[0].durationSec / 60))} min
                  {todayWorkouts[0].est_kcal_burned
                    ? ` · ${todayWorkouts[0].est_kcal_burned} kcal`
                    : ''}
                </p>
              ) : nextWorkoutTemplate ? (
                <p className="truncate text-xs text-muted-foreground">
                  {nextWorkoutTemplate.name} · {nextWorkoutTemplate.exercises.length}{' '}
                  {nextWorkoutTemplate.exercises.length === 1 ? 'exercise' : 'exercises'}
                </p>
              ) : (
                <p className="truncate text-xs text-muted-foreground">
                  Ready for a session?
                </p>
              )}
            </div>
          </div>

          {todayWorkouts.length > 0 && todayWorkouts[0] ? (
            <div className="flex items-center gap-2 shrink-0">
              {todayWorkouts[0].prCount > 0 ? (
                <Badge variant="amber">
                  <Trophy className="h-3 w-3" />
                  {todayWorkouts[0].prCount} PR
                </Badge>
              ) : null}
              <Button asChild variant="secondary" size="sm" className="h-9">
                <Link href={`/workouts/summary/${todayWorkouts[0].id}`}>View</Link>
              </Button>
            </div>
          ) : nextWorkoutTemplate ? (
            <Button asChild size="sm" className="h-9 shrink-0">
              <Link href={`/workouts/active?template=${nextWorkoutTemplate.id}`}>
                <Play className="h-3.5 w-3.5 fill-current" />
                Start
              </Link>
            </Button>
          ) : (
            <Button asChild variant="secondary" size="sm" className="h-9 shrink-0">
              <Link href="/workouts">Open</Link>
            </Button>
          )}
        </div>
      </Card>

      {/* Cook Something Card */}
      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <ChefHat className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-foreground">Cook something</h3>
              {initialCook?.recipes[0] ? (
                <p className="truncate text-xs text-muted-foreground">
                  {initialCook.recipes[0].title} ·{' '}
                  {initialCook.recipes[0].pantry_match.haveCount}/
                  {initialCook.recipes[0].pantry_match.totalCount} in pantry
                </p>
              ) : (
                <p className="truncate text-xs text-muted-foreground">
                  {initialCook && initialCook.pantryItems.length > 0
                    ? `${initialCook.pantryItems.length} pantry items ready`
                    : 'Get macro-verified recipes from your pantry'}
                </p>
              )}
            </div>
          </div>

          <Button asChild variant="secondary" size="sm" className="h-9 shrink-0">
            <Link
              href={
                initialCook?.recipes[0]
                  ? `/cook/recipes/${initialCook.recipes[0].id}`
                  : '/cook'
              }
            >
              {initialCook?.recipes[0] ? 'View' : 'Open'}
            </Link>
          </Button>
        </div>
      </Card>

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

      <CheckInSheet
        open={checkinSheetOpen}
        onOpenChange={setCheckinSheetOpen}
        userId={userId}
        todayIso={todayIso}
        initialData={checkinsData}
      />
    </div>
  );
}
