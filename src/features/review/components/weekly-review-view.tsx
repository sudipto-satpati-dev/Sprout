'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChefHat,
  Droplets,
  Dumbbell,
  Flag,
  Flame,
  ListChecks,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  createChallengeFromFocusClient,
  fetchWeeklyReviewClient,
  reviewQueryKeys,
  type SimpleGroupOption,
} from '@/features/review/queries';
import type { WeeklyReviewResult } from '@/lib/ai/insights-ai';
import {
  buildWeekSummaryHeading,
  computeHabitCompletionPct,
  computeHomeCookedPct,
  computeMacroSplitPercentages,
  formatSleepDurationShort,
  formatWeekRangeLabel,
  getShortWeekdayLabel,
  kgToLb,
  shiftIsoDate,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { UnitSystem } from '@/types';

interface WeeklyReviewViewProps {
  userId: string;
  currentWeekStart: string;
  initialReview: WeeklyReviewResult;
  unitSystem: UnitSystem;
  hideCalories: boolean;
  groups: SimpleGroupOption[];
}

export function WeeklyReviewView({
  userId,
  currentWeekStart,
  initialReview,
  unitSystem,
  hideCalories,
  groups,
}: WeeklyReviewViewProps) {
  const queryClient = useQueryClient();
  const [selectedWeekStart, setSelectedWeekStart] = useState(currentWeekStart);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(groups[0]?.id ?? '');
  const [challengeFeedback, setChallengeFeedback] = useState<string | null>(null);

  const {
    data: review = initialReview,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: reviewQueryKeys.week(userId, selectedWeekStart),
    queryFn: () => fetchWeeklyReviewClient({ weekStart: selectedWeekStart }),
    initialData:
      selectedWeekStart === initialReview.weekStart &&
      initialReview.aiStatus !== 'pending_ai'
        ? initialReview
        : undefined,
    placeholderData:
      selectedWeekStart === initialReview.weekStart ? initialReview : undefined,
    staleTime: 60_000,
  });

  const refreshInsightsMutation = useMutation({
    mutationFn: () =>
      fetchWeeklyReviewClient({ weekStart: selectedWeekStart, refresh: true }),
    onSuccess: (nextData) => {
      queryClient.setQueryData(reviewQueryKeys.week(userId, selectedWeekStart), nextData);
    },
  });

  const setChallengeMutation = useMutation({
    mutationFn: () =>
      createChallengeFromFocusClient({
        userId,
        weekStart: selectedWeekStart,
        title: review.insights.focus_title,
        metric: review.insights.focus_metric,
        target: review.insights.focus_target,
        groupId: groups.length > 0 ? selectedGroupId || groups[0]?.id : null,
      }),
    onSuccess: (result) => {
      setChallengeFeedback(
        result.kind === 'group_challenge'
          ? 'Group challenge created for next week!'
          : 'Saved to your habits for next week!',
      );
      queryClient.setQueryData<WeeklyReviewResult>(
        reviewQueryKeys.week(userId, selectedWeekStart),
        (old) => (old ? { ...old, challengeCreatedId: result.id } : old),
      );
    },
    onError: (err) => {
      setChallengeFeedback(
        err instanceof Error ? err.message : 'Could not save challenge right now.',
      );
    },
  });

  const stats = review.stats;
  const { headline, badge } = buildWeekSummaryHeading(stats);
  const habitPct = computeHabitCompletionPct(
    stats.habit_done_count,
    stats.habit_scheduled_count,
  );
  const homeCookedPct = computeHomeCookedPct(stats.home_meals, stats.total_meals);
  const macroPct = computeMacroSplitPercentages(
    stats.avg_protein_g,
    stats.avg_carbs_g,
    stats.avg_fat_g,
  );

  const maxChartKcal = Math.max(
    stats.calorie_target * 1.25,
    ...stats.daily_calories.map((d) => d.kcal),
    100,
  );
  const goalLineBottomPct = Math.min(
    94,
    Math.max(10, Math.round((stats.calorie_target / maxChartKcal) * 100)),
  );

  const donutGradient =
    macroPct.proteinPct + macroPct.carbsPct + macroPct.fatPct > 0
      ? `conic-gradient(var(--macro-protein) 0% ${macroPct.proteinPct}%, var(--macro-carbs) ${macroPct.proteinPct}% ${macroPct.proteinPct + macroPct.carbsPct}%, var(--macro-fat) ${macroPct.proteinPct + macroPct.carbsPct}% 100%)`
      : 'conic-gradient(var(--muted) 0% 100%)';

  const canGoNext = selectedWeekStart < currentWeekStart;

  function formatWeightDelta(deltaKg: number | null): string {
    if (deltaKg === null) return '—';
    const isImp = unitSystem === 'imperial';
    const val = isImp ? kgToLb(Math.abs(deltaKg), 1) : Math.abs(deltaKg).toFixed(1);
    const unit = isImp ? 'lb' : 'kg';
    if (Math.abs(deltaKg) < 0.05) return `0.0 ${unit}`;
    return `${val} ${unit}`;
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Week Header & Switcher */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => {
              setChallengeFeedback(null);
              setSelectedWeekStart((w) => shiftIsoDate(w, -7));
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>

          <h2 className="whitespace-nowrap text-base font-bold text-foreground">
            Your week, {formatWeekRangeLabel(selectedWeekStart)}
          </h2>

          <button
            type="button"
            aria-label="Next week"
            disabled={!canGoNext}
            onClick={() => {
              if (!canGoNext) return;
              setChallengeFeedback(null);
              setSelectedWeekStart((w) => shiftIsoDate(w, 7));
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="w-9" />
      </div>

      {isError ? (
        <Card className="p-5 text-center space-y-3">
          <p className="text-sm font-medium text-destructive">
            Could not load this week&apos;s summary right now.
          </p>
          <Button type="button" variant="secondary" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      ) : null}

      {/* Top Summary Card */}
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-bold text-foreground">{headline}</h3>
            {isFetching ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : null}
          </div>
          <Badge variant="emerald">{badge}</Badge>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-muted/55 p-3">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Flame className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
              <span className="text-xs font-medium">
                {hideCalories ? 'Days logged' : 'Avg calories'}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-foreground">
                {hideCalories
                  ? stats.logging_days
                  : Math.round(stats.avg_kcal).toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">
                {hideCalories ? 'of 7 days' : 'kcal'}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-muted/55 p-3">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Dumbbell className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
              <span className="text-xs font-medium">Workouts</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-foreground">
                {stats.workouts_count}
              </span>
              <span className="text-xs text-muted-foreground">
                {stats.workouts_count === 1 ? 'session' : 'sessions'}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-muted/55 p-3">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <ListChecks className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
              <span className="text-xs font-medium">Habits</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-foreground">{habitPct}%</span>
              <span className="text-xs text-muted-foreground">completed</span>
            </div>
          </div>

          <div className="rounded-xl bg-muted/55 p-3">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              {stats.weight_delta_kg !== null && stats.weight_delta_kg > 0.05 ? (
                <TrendingUp className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
              ) : (
                <TrendingDown className="h-4 w-4 text-emerald" strokeWidth={1.75} />
              )}
              <span className="text-xs font-medium">Weight trend</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-brand-text">
                {stats.weight_delta_kg === null
                  ? '—'
                  : stats.weight_delta_kg < -0.05
                    ? `↓ ${formatWeightDelta(stats.weight_delta_kg)}`
                    : stats.weight_delta_kg > 0.05
                      ? `↑ ${formatWeightDelta(stats.weight_delta_kg)}`
                      : formatWeightDelta(stats.weight_delta_kg)}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Daily Calories Bar Chart */}
      {!hideCalories ? (
        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-foreground">Daily calories</h3>
              <p className="text-xs text-muted-foreground">
                Goal: {stats.calorie_target.toLocaleString()} kcal / day
              </p>
            </div>
            <Badge variant="emerald">
              {stats.days_on_target} {stats.days_on_target === 1 ? 'day' : 'days'} on
              target
            </Badge>
          </div>

          <div className="relative flex h-44 flex-col justify-end pt-6 pb-1">
            <div
              style={{ bottom: `${goalLineBottomPct}%` }}
              className="pointer-events-none absolute right-0 left-0 flex justify-end border-t-2 border-dashed border-border"
            >
              <span className="-mt-2.5 bg-card px-1 text-[11px] font-medium text-muted-foreground">
                {stats.calorie_target.toLocaleString()}
              </span>
            </div>

            <div className="relative z-10 grid h-32 grid-cols-7 items-end gap-2">
              {stats.daily_calories.map((day) => {
                const heightPct = day.logged
                  ? Math.max(
                      8,
                      Math.min(100, Math.round((day.kcal / maxChartKcal) * 100)),
                    )
                  : 4;
                return (
                  <div
                    key={day.date}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                  >
                    <div
                      title={`${getShortWeekdayLabel(day.date)}: ${Math.round(day.kcal)} kcal`}
                      style={{ height: `${heightPct}%` }}
                      className={cn(
                        'w-full max-w-[26px] rounded-t-lg transition-all',
                        day.logged ? 'bg-emerald' : 'bg-muted',
                      )}
                    />
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {getShortWeekdayLabel(day.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      ) : null}

      {/* Macro Split Donut Card */}
      {!hideCalories ? (
        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-foreground">Macro split</h3>
            <span className="text-xs text-muted-foreground">Daily average</span>
          </div>

          <div className="flex items-center gap-5">
            <div
              style={{ background: donutGradient }}
              className="relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
            >
              <div className="flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full bg-card">
                <span className="text-sm font-bold text-foreground">
                  {Math.round(stats.avg_kcal).toLocaleString()}
                </span>
                <span className="text-[11px] text-muted-foreground">kcal</span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-macro-protein" />
                  <span className="text-sm font-medium text-foreground">Protein</span>
                </div>
                <span className="text-sm font-semibold text-foreground">
                  {Math.round(stats.avg_protein_g)} g{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    {macroPct.proteinPct}%
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-macro-carbs" />
                  <span className="text-sm font-medium text-foreground">Carbs</span>
                </div>
                <span className="text-sm font-semibold text-foreground">
                  {Math.round(stats.avg_carbs_g)} g{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    {macroPct.carbsPct}%
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-macro-fat" />
                  <span className="text-sm font-medium text-foreground">Fat</span>
                </div>
                <span className="text-sm font-semibold text-foreground">
                  {Math.round(stats.avg_fat_g)} g{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    {macroPct.fatPct}%
                  </span>
                </span>
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Secondary Metric Cards Row */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="flex flex-col gap-1.5 p-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-macro-protein/15 text-macro-protein">
            <BedDouble className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <span className="text-[11px] font-medium text-muted-foreground">Sleep avg</span>
          <span className="text-base font-bold text-foreground">
            {formatSleepDurationShort(stats.avg_sleep_hours)}
          </span>
        </Card>

        <Card className="flex flex-col gap-1.5 p-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-soft text-sky">
            <Droplets className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <span className="text-[11px] font-medium text-muted-foreground">
            Water days
          </span>
          <span className="text-base font-bold text-foreground">
            {stats.water_days} of 7
          </span>
        </Card>

        <Card className="flex flex-col gap-1.5 p-3.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <ChefHat className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <span className="text-[11px] font-medium text-muted-foreground">
            Home-cooked
          </span>
          <span className="text-base font-bold text-foreground">{homeCookedPct}%</span>
        </Card>
      </div>

      {/* Insights Card */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-macro-carbs" strokeWidth={1.75} />
            <h3 className="text-base font-bold text-foreground">Insights</h3>
            <Badge variant={review.insights.source === 'ai' ? 'amber' : 'outline'}>
              {review.insights.source === 'ai' ? 'AI insights' : 'Summary'}
            </Badge>
          </div>

          <button
            type="button"
            disabled={refreshInsightsMutation.isPending}
            onClick={() => refreshInsightsMutation.mutate()}
            aria-label="Refresh weekly insights"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-45"
          >
            <RefreshCw
              className={cn(
                'h-4 w-4',
                refreshInsightsMutation.isPending && 'animate-spin',
              )}
              strokeWidth={1.75}
            />
          </button>
        </div>

        <div className="space-y-2.5">
          {review.insights.insights.map((tip, index) => (
            <div
              key={`${index}-${tip.slice(0, 24)}`}
              className="flex items-start gap-3 rounded-xl bg-muted/55 p-3"
            >
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-text"
                strokeWidth={1.75}
              />
              <p className="text-sm leading-5 text-foreground">{tip}</p>
            </div>
          ))}
        </div>

        {review.aiStatus === 'quota' ? (
          <p className="mt-2.5 text-xs text-muted-foreground">
            Daily AI insight limit reached — showing deterministic highlights instead.
          </p>
        ) : null}
      </Card>

      {/* Focus for Next Week Card */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Flag className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
          <h3 className="text-base font-bold text-foreground">Focus for next week</h3>
        </div>

        <p className="text-base font-medium text-foreground">
          {review.insights.focus_title}
        </p>

        {groups.length > 0 && !review.challengeCreatedId ? (
          <div>
            <label
              htmlFor="review-challenge-group"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Create challenge in group
            </label>
            <select
              id="review-challenge-group"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="min-h-[44px] w-full rounded-[14px] border border-input bg-background px-3 text-sm font-medium text-foreground"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <Button
          type="button"
          disabled={Boolean(review.challengeCreatedId) || setChallengeMutation.isPending}
          onClick={() => setChallengeMutation.mutate()}
          variant={review.challengeCreatedId ? 'secondary' : 'default'}
          className="w-full"
        >
          {setChallengeMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving challenge...
            </>
          ) : review.challengeCreatedId ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              Challenge set for next week
            </>
          ) : groups.length > 0 ? (
            'Set as challenge'
          ) : (
            'Save as next-week focus'
          )}
        </Button>

        {challengeFeedback ? (
          <p className="text-center text-xs font-medium text-brand-text">
            {challengeFeedback}
          </p>
        ) : null}
      </Card>
    </div>
  );
}
