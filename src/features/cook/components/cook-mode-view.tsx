'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FinishCookingSheet } from '@/features/cook/components/finish-cooking-sheet';
import {
  findCachedAiRecipeById,
  getCookOverviewClient,
  logRecipeAsMealAndDeductPantry,
  readCookSnapshot,
} from '@/features/cook/queries';
import type { CookOverviewData, RecipeView } from '@/features/cook/types';
import { round1 } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { MealEnum } from '@/types';

interface CookModeViewProps {
  userId: string;
  todayIso: string;
  recipeId: string;
  initialServings: number;
  hideCalories: boolean;
  initialRecipe: RecipeView | null;
  initialOverview: CookOverviewData | null;
}

const TIMER_RADIUS = 88;
const TIMER_CIRCUMFERENCE = 2 * Math.PI * TIMER_RADIUS;

function formatTimerMMSS(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playGentleChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Ignore audio context blocks
  }
}

export function CookModeView({
  userId,
  todayIso,
  recipeId,
  initialServings,
  hideCalories,
  initialRecipe,
  initialOverview,
}: CookModeViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: overview } = useQuery({
    queryKey: ['cook-overview', userId, todayIso],
    queryFn: () => getCookOverviewClient(userId, todayIso),
    initialData: initialOverview ?? readCookSnapshot(userId) ?? undefined,
    staleTime: 30_000,
  });

  const recipe: RecipeView | null = useMemo(() => {
    const fromOverview = overview?.recipes.find((r) => r.id === recipeId);
    if (fromOverview) return fromOverview;
    if (initialRecipe) return initialRecipe;
    return findCachedAiRecipeById(userId, recipeId);
  }, [overview, initialRecipe, userId, recipeId]);

  const steps = useMemo(() => recipe?.steps ?? [], [recipe?.steps]);
  const [stepIndex, setStepIndex] = useState(0);
  const currentStep = steps[stepIndex] ?? null;

  const stepTimerTotal = currentStep?.timer_seconds ?? 0;
  const [remainingSeconds, setRemainingSeconds] = useState<number>(stepTimerTotal);
  const [timerRunning, setTimerRunning] = useState(false);

  const [keepAwake, setKeepAwake] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [finishSheetOpen, setFinishSheetOpen] = useState(false);

  const goToStep = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(steps.length - 1, nextIndex));
      setStepIndex(clamped);
      setTimerRunning(false);
      setRemainingSeconds(steps[clamped]?.timer_seconds ?? 0);
    },
    [steps],
  );

  // Countdown tick
  useEffect(() => {
    if (!timerRunning || stepTimerTotal <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          playGentleChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, stepTimerTotal]);

  // Screen Wake Lock management
  const requestWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  useEffect(() => {
    if (!keepAwake) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      return;
    }

    const timerId = window.setTimeout(() => {
      void requestWakeLock();
    }, 0);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && keepAwake) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [keepAwake, requestWakeLock]);

  if (!recipe || steps.length === 0) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0E1512] px-6 text-center text-[#F3F7F4]">
        <p className="text-lg font-bold">Recipe steps unavailable</p>
        <p className="mt-2 text-sm text-[#9CA9A1]">
          Return to Cook to pick a recipe.
        </p>
        <Button
          type="button"
          onClick={() => router.push('/cook')}
          className="mt-5 rounded-full"
        >
          Back to Cook
        </Button>
      </div>
    );
  }

  const progressPct = Math.round(((stepIndex + 1) / steps.length) * 100);
  const isLastStep = stepIndex === steps.length - 1;
  const timerProgress =
    stepTimerTotal > 0 ? (stepTimerTotal - remainingSeconds) / stepTimerTotal : 0;
  const timerDashOffset = TIMER_CIRCUMFERENCE * timerProgress;
  const scaleFactor = initialServings / Math.max(1, recipe.servings);

  async function handleFinishLog(payload: {
    meal: MealEnum;
    servings: number;
    deductPantry: boolean;
    rating: number | null;
  }) {
    await logRecipeAsMealAndDeductPantry({
      userId,
      recipe: recipe!,
      meal: payload.meal,
      logDate: todayIso,
      servings: payload.servings,
      deductPantry: payload.deductPantry,
      pantryItems: overview?.pantryItems ?? [],
      rating: payload.rating,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['cook-overview', userId, todayIso] }),
      queryClient.invalidateQueries({ queryKey: ['diary-day', userId, todayIso] }),
    ]);
    router.push('/cook');
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0E1512] text-[#F3F7F4] px-4 pt-5 pb-4 safe-top safe-bottom">
      <div className="mx-auto flex h-full w-full max-w-md flex-col justify-between">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight">
                Step {stepIndex + 1} of {steps.length}
              </span>
              <span className="truncate text-xs text-[#9CA9A1]">{recipe.title}</span>
            </div>
            <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-[#17211C]">
              <div
                className="h-full rounded-full bg-emerald transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setKeepAwake((prev) => {
                  const next = !prev;
                  if (!next) setWakeLockActive(false);
                  return next;
                });
              }}
              aria-pressed={keepAwake}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                keepAwake
                  ? 'border-emerald/40 bg-[#17211C] text-[#F3F7F4]'
                  : 'border-[#26382F] bg-[#17211C]/60 text-[#9CA9A1]',
              )}
            >
              <Sun
                className={cn(
                  'h-3.5 w-3.5',
                  keepAwake
                    ? wakeLockActive
                      ? 'text-emerald'
                      : 'text-amber-400'
                    : 'text-[#9CA9A1]',
                )}
              />
              <span className="whitespace-nowrap">
                {keepAwake ? 'Screen on' : 'Auto lock'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Close cook mode"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#26382F] bg-[#17211C] text-[#F3F7F4] active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Center Step + Optional Circular Timer */}
        <main className="flex-1 flex flex-col items-center justify-center py-6 gap-8">
          <h1 className="text-center text-2xl font-bold leading-snug tracking-tight px-2">
            {currentStep?.text}
          </h1>

          {stepTimerTotal > 0 ? (
            <div className="flex flex-col items-center gap-5">
              <div className="relative flex h-52 w-52 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 200 200">
                  <circle
                    cx="100"
                    cy="100"
                    r={TIMER_RADIUS}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r={TIMER_RADIUS}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={TIMER_CIRCUMFERENCE}
                    strokeDashoffset={timerDashOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-bold tabular-nums tracking-tight">
                    {formatTimerMMSS(remainingSeconds)}
                  </span>
                  <span className="mt-1 text-xs font-medium text-[#9CA9A1]">
                    {timerRunning
                      ? 'Cooking...'
                      : remainingSeconds === 0
                        ? 'Timer complete!'
                        : remainingSeconds < stepTimerTotal
                          ? 'Paused'
                          : `${Math.max(1, Math.round(stepTimerTotal / 60))} min timer`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (remainingSeconds === 0) {
                      setRemainingSeconds(stepTimerTotal);
                    }
                    setTimerRunning((prev) => !prev);
                  }}
                  className="flex h-12 items-center justify-center gap-2 rounded-full bg-emerald px-7 text-sm font-bold text-[#043927] shadow-lg active:scale-95"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="h-5 w-5" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-5 w-5 fill-current" />
                      {remainingSeconds === 0 ? 'Restart' : 'Start'}
                    </>
                  )}
                </button>

                {remainingSeconds < stepTimerTotal ? (
                  <button
                    type="button"
                    aria-label="Reset timer"
                    onClick={() => {
                      setTimerRunning(false);
                      setRemainingSeconds(stepTimerTotal);
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-full border border-[#26382F] bg-[#17211C] text-[#F3F7F4] active:scale-95"
                  >
                    <RotateCcw className="h-5 w-5" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </main>

        {/* Footer Controls */}
        <footer className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => goToStep(stepIndex - 1)}
              className="flex h-[52px] items-center justify-center gap-2 rounded-full border border-[#26382F] bg-[#17211C] text-sm font-semibold text-[#F3F7F4] disabled:opacity-40 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </button>

            {isLastStep ? (
              <button
                type="button"
                onClick={() => setFinishSheetOpen(true)}
                className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-emerald text-sm font-bold text-[#043927] active:scale-95"
              >
                <Check className="h-4 w-4" />
                Finish cooking
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(stepIndex + 1)}
                className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-emerald text-sm font-bold text-[#043927] active:scale-95"
              >
                Next
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIngredientsOpen(true)}
            className="flex w-full flex-col items-center justify-center gap-1 pt-1 text-[#9CA9A1] hover:text-[#F3F7F4]"
          >
            <span className="h-1 w-10 rounded-full bg-white/25" />
            <span className="inline-flex items-center gap-1 text-xs font-semibold">
              Ingredients ({recipe.ingredients.length})
              <ChevronUp className="h-4 w-4" />
            </span>
          </button>
        </footer>
      </div>

      {/* Expandable Ingredients Drawer */}
      {ingredientsOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setIngredientsOpen(false)}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Recipe ingredients"
            className="relative z-10 w-full max-w-md rounded-t-[24px] border-t border-[#26382F] bg-[#17211C] p-5 text-[#F3F7F4] safe-bottom"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Ingredients</h2>
                <p className="text-xs text-emerald">
                  {initialServings} {initialServings === 1 ? 'serving' : 'servings'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIngredientsOpen(false)}
                aria-label="Close ingredients"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="max-h-64 divide-y divide-[#26382F] overflow-y-auto">
              {recipe.ingredients.map((ing) => (
                <li
                  key={`${ing.name}-${ing.unit}`}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <span>{ing.name}</span>
                  <span className="font-semibold text-[#9CA9A1]">
                    {round1(ing.quantity * scaleFactor)} {ing.unit}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      <FinishCookingSheet
        open={finishSheetOpen}
        onOpenChange={setFinishSheetOpen}
        recipe={recipe}
        pantryItems={overview?.pantryItems ?? []}
        homeCookedThisMonth={overview?.homeCookingStats.homeCookedThisMonth ?? 0}
        hideCalories={hideCalories}
        initialServings={1}
        onConfirmLog={handleFinishLog}
      />
    </div>
  );
}
