'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Dumbbell,
  Flame,
  LineChart,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ExercisePickerSheet } from '@/features/workouts/components/exercise-picker-sheet';
import {
  clearActiveWorkoutDraft,
  getWorkoutsOverviewClient,
  readActiveWorkoutDraft,
  saveActiveWorkoutDraft,
  saveWorkoutsSnapshot,
  saveWorkoutSessionWithOffline,
} from '@/features/workouts/queries';
import type {
  ActiveExerciseDraft,
  ActiveSetRowDraft,
  ActiveWorkoutDraft,
  ExercisePreviousPerformance,
  WorkoutsOverviewData,
} from '@/features/workouts/types';
import {
  buildExercisePrBaseline,
  DEFAULT_REST_SECONDS,
  estimateWorkoutCaloriesBurned,
  evaluateSessionSets,
  evaluateSetAgainstBaseline,
  formatDurationCompact,
  formatMuscleLabel,
  kgToLb,
  lbToKg,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { Exercise, UnitSystem } from '@/types';

interface ActiveWorkoutViewProps {
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  templateIdParam: string | null;
  freshParam: boolean;
  fallbackBodyWeightKg: number | null;
  initialData: WorkoutsOverviewData;
}

function formatWeightForDisplay(weightKg: number | null, unitSystem: UnitSystem): string {
  if (weightKg === null || weightKg <= 0) return '';
  if (unitSystem === 'imperial') {
    return String(kgToLb(weightKg, 1));
  }
  return String(Math.round(weightKg * 10) / 10);
}

function parseWeightToKg(raw: string, unitSystem: UnitSystem): number | null {
  const num = Number(raw);
  if (!raw.trim() || !Number.isFinite(num) || num < 0) return null;
  if (unitSystem === 'imperial') {
    return lbToKg(num, 2);
  }
  return Math.round(num * 100) / 100;
}

function formatPreviousInline(
  prev: ExercisePreviousPerformance | undefined,
  setIndex: number,
  isCardio: boolean,
  unitSystem: UnitSystem,
): string {
  if (!prev || prev.lastSets.length === 0) return '—';
  const match = prev.lastSets[setIndex] ?? prev.lastSets[prev.lastSets.length - 1];
  if (!match) return '—';

  if (isCardio) {
    const mins = match.duration_sec ? Math.round(match.duration_sec / 60) : null;
    const dist = match.distance_m
      ? Math.round((match.distance_m / 1000) * 10) / 10
      : null;
    if (mins && dist) return `${mins}m · ${dist}km`;
    if (mins) return `${mins} min`;
    if (match.reps) return `${match.reps} reps`;
    return '—';
  }

  const reps = match.reps ?? 0;
  if (match.weight_kg && match.weight_kg > 0) {
    const label =
      unitSystem === 'imperial'
        ? `${kgToLb(match.weight_kg, 1)} lb`
        : `${Math.round(match.weight_kg * 10) / 10} kg`;
    return `${label} × ${reps}`;
  }
  if (reps > 0) return `BW × ${reps}`;
  return '—';
}

function buildInitialExerciseDraft(
  exercise: Exercise,
  position: number,
  targetSets: number,
  targetRepsMin: number,
  restSeconds: number,
  previous: ExercisePreviousPerformance | undefined,
  unitSystem: UnitSystem,
): ActiveExerciseDraft {
  const sets: ActiveSetRowDraft[] = [];

  for (let i = 0; i < targetSets; i++) {
    const prevSet =
      previous?.lastSets[i] ?? previous?.lastSets[previous.lastSets.length - 1];
    sets.push({
      id: generateUuid(),
      set_index: i,
      reps: prevSet?.reps ? String(prevSet.reps) : String(targetRepsMin),
      weight: formatWeightForDisplay(prevSet?.weight_kg ?? null, unitSystem),
      durationMin: prevSet?.duration_sec
        ? String(Math.max(1, Math.round(prevSet.duration_sec / 60)))
        : exercise.is_cardio
          ? '15'
          : '',
      distanceKm: prevSet?.distance_m
        ? String(Math.round((prevSet.distance_m / 1000) * 10) / 10)
        : '',
      rpe: '',
      is_warmup: false,
      completed: false,
      is_pr: false,
      pr_kinds: [],
      est_1rm: null,
    });
  }

  return {
    exercise,
    position,
    restSeconds,
    sets,
  };
}

function playRestCompleteChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore audio errors
  }
}

export function ActiveWorkoutView({
  userId,
  todayIso,
  unitSystem,
  templateIdParam,
  freshParam,
  fallbackBodyWeightKg,
  initialData,
}: ActiveWorkoutViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const workoutsQuery = useQuery({
    queryKey: ['workouts', userId],
    queryFn: () => getWorkoutsOverviewClient(userId, todayIso, fallbackBodyWeightKg),
    initialData,
    staleTime: 30 * 1000,
  });

  const data = workoutsQuery.data ?? initialData;
  const weightUnitLabel = unitSystem === 'imperial' ? 'lb' : 'kg';

  const createDraftFromTemplateOrEmpty = useMemo(() => {
    return (tplId: string | null): ActiveWorkoutDraft => {
      const tpl = tplId ? data.templates.find((t) => t.id === tplId) : null;
      const nowMs = Date.now();
      return {
        sessionId: generateUuid(),
        templateId: tpl?.id ?? null,
        name: tpl?.name ?? 'Workout',
        logDate: todayIso,
        startedAt: new Date(nowMs).toISOString(),
        elapsedSec: 0,
        lastResumedAt: nowMs,
        isPaused: false,
        notes: '',
        exercises: tpl
          ? tpl.exercises.map((item, idx) =>
              buildInitialExerciseDraft(
                item.exercise,
                idx,
                item.target_sets,
                item.target_reps_min,
                item.rest_seconds,
                data.previousByExerciseId[item.exercise.id],
                unitSystem,
              ),
            )
          : [],
      };
    };
  }, [data.previousByExerciseId, data.templates, todayIso, unitSystem]);

  const [workoutState, setWorkoutState] = useState<{
    draft: ActiveWorkoutDraft | null;
    conflictDraft: ActiveWorkoutDraft | null;
  }>({
    draft: null,
    conflictDraft: null,
  });
  const draft = workoutState.draft;
  const conflictDraft = workoutState.conflictDraft;

  const setDraft = (
    updater:
      | ActiveWorkoutDraft
      | null
      | ((prev: ActiveWorkoutDraft | null) => ActiveWorkoutDraft | null),
  ) => {
    setWorkoutState((prev) => ({
      ...prev,
      draft: typeof updater === 'function' ? updater(prev.draft) : updater,
    }));
  };

  const setConflictDraft = (conflict: ActiveWorkoutDraft | null) => {
    setWorkoutState((prev) => ({ ...prev, conflictDraft: conflict }));
  };

  const [tickMs, setTickMs] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openMenuExerciseIdx, setOpenMenuExerciseIdx] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [restSecondsLeft, setRestSecondsLeft] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [pendingRemoveExIdx, setPendingRemoveExIdx] = useState<number | null>(null);

  // Initialize from localStorage draft or template/fresh params via animation frame
  // (Strict-Mode safe: checks prev.draft inside state updater so cancelled mounts don't lock out init)
  useEffect(() => {
    saveWorkoutsSnapshot(userId, initialData);
    const frameId = window.requestAnimationFrame(() => {
      setWorkoutState((prev) => {
        if (prev.draft) return prev;

        const existing = readActiveWorkoutDraft(userId);

        if (existing && (templateIdParam || freshParam)) {
          const hasProgress = existing.exercises.some((ex) =>
            ex.sets.some((s) => s.completed),
          );
          const isDifferentTemplate =
            (templateIdParam && existing.templateId !== templateIdParam) ||
            (freshParam && existing.exercises.length > 0);

          if (hasProgress && isDifferentTemplate) {
            return {
              draft: existing,
              conflictDraft: existing,
            };
          }
        }

        if (existing && !templateIdParam && !freshParam) {
          return {
            draft: existing,
            conflictDraft: null,
          };
        }

        const next = createDraftFromTemplateOrEmpty(templateIdParam);
        saveActiveWorkoutDraft(userId, next);
        return {
          draft: next,
          conflictDraft: null,
        };
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [createDraftFromTemplateOrEmpty, freshParam, initialData, templateIdParam, userId]);

  // Persist draft on change
  useEffect(() => {
    if (draft) {
      saveActiveWorkoutDraft(userId, draft);
    }
  }, [draft, userId]);

  const hasDraft = Boolean(draft);
  const isDraftPaused = draft?.isPaused ?? true;

  // Elapsed workout timer tick
  useEffect(() => {
    if (!hasDraft || isDraftPaused) return;
    const id = window.setInterval(() => {
      setTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasDraft, isDraftPaused]);

  const displayElapsedSec = useMemo(() => {
    if (!draft) return 0;
    if (draft.isPaused || draft.lastResumedAt === null) {
      return draft.elapsedSec;
    }
    const now = tickMs ?? draft.lastResumedAt;
    return draft.elapsedSec + Math.max(0, Math.floor((now - draft.lastResumedAt) / 1000));
  }, [draft, tickMs]);

  // Rest countdown timer
  useEffect(() => {
    if (restSecondsLeft === null) return;
    if (restSecondsLeft <= 0) {
      playRestCompleteChime();
      const timeout = window.setTimeout(() => setRestSecondsLeft(null), 1500);
      return () => window.clearTimeout(timeout);
    }

    const id = window.setInterval(() => {
      setRestSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [restSecondsLeft]);

  function handleTogglePause() {
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.isPaused) {
        return {
          ...prev,
          isPaused: false,
          lastResumedAt: Date.now(),
        };
      }
      const accrued =
        prev.lastResumedAt !== null
          ? Math.max(0, Math.floor((Date.now() - prev.lastResumedAt) / 1000))
          : 0;
      return {
        ...prev,
        isPaused: true,
        elapsedSec: prev.elapsedSec + accrued,
        lastResumedAt: null,
      };
    });
  }

  function updateSetRow(
    exIdx: number,
    setIdx: number,
    patch: Partial<ActiveSetRowDraft>,
    recomputePr = false,
  ) {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextExercises = prev.exercises.map((exDraft, eIdx) => {
        if (eIdx !== exIdx) return exDraft;
        const nextSets = exDraft.sets.map((row, sIdx) =>
          sIdx === setIdx ? { ...row, ...patch } : row,
        );

        // Live PR check for completed working sets
        const prevHistory = data.previousByExerciseId[exDraft.exercise.id];
        const baseline = buildExercisePrBaseline(
          (prevHistory?.priorWorkingSets ?? []).map((p) => ({
            exercise_id: exDraft.exercise.id,
            weight_kg: p.weightKg,
            reps: p.reps,
            is_warmup: false,
          })),
        );

        const evaluated = nextSets.map((row) => {
          if (!row.completed || row.is_warmup) {
            return { ...row, is_pr: false, pr_kinds: [], est_1rm: null };
          }
          const wKg = parseWeightToKg(row.weight, unitSystem);
          const repsVal = row.reps.trim()
            ? Math.max(0, Math.round(Number(row.reps)))
            : null;
          const res = evaluateSetAgainstBaseline(
            {
              weightKg: wKg,
              reps: repsVal,
              isWarmup: row.is_warmup,
            },
            baseline,
          );
          if (baseline.hasPriorHistory && repsVal && repsVal > 0) {
            const w = wKg ?? 0;
            if (w > baseline.bestWeightKg) baseline.bestWeightKg = w;
            if (res.est1Rm > baseline.bestEst1Rm) baseline.bestEst1Rm = res.est1Rm;
            if (repsVal > baseline.maxReps) baseline.maxReps = repsVal;
            baseline.priorWorkingSets.push({ weightKg: w, reps: repsVal });
          }
          return {
            ...row,
            is_pr: recomputePr || row.completed ? res.isPr : false,
            pr_kinds: res.kinds,
            est_1rm: res.est1Rm > 0 ? res.est1Rm : null,
          };
        });

        return { ...exDraft, sets: evaluated };
      });
      return { ...prev, exercises: nextExercises };
    });
  }

  function handleToggleSetComplete(exIdx: number, setIdx: number) {
    if (!draft) return;
    const exDraft = draft.exercises[exIdx];
    const row = exDraft?.sets[setIdx];
    if (!exDraft || !row) return;

    const nextCompleted = !row.completed;
    updateSetRow(exIdx, setIdx, { completed: nextCompleted }, true);

    if (nextCompleted && exDraft.restSeconds > 0) {
      setRestSecondsLeft(exDraft.restSeconds);
    }
  }

  function handleAddSet(exIdx: number, isWarmup = false) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((exDraft, idx) => {
          if (idx !== exIdx) return exDraft;
          const last = exDraft.sets[exDraft.sets.length - 1];
          const newSet: ActiveSetRowDraft = {
            id: generateUuid(),
            set_index: exDraft.sets.length,
            reps: last?.reps ?? (exDraft.exercise.is_cardio ? '' : '10'),
            weight: isWarmup ? '' : (last?.weight ?? ''),
            durationMin: last?.durationMin ?? (exDraft.exercise.is_cardio ? '15' : ''),
            distanceKm: last?.distanceKm ?? '',
            rpe: '',
            is_warmup: isWarmup,
            completed: false,
            is_pr: false,
            pr_kinds: [],
            est_1rm: null,
          };
          const nextSets = isWarmup
            ? [newSet, ...exDraft.sets].map((s, i) => ({ ...s, set_index: i }))
            : [...exDraft.sets, newSet];
          return { ...exDraft, sets: nextSets };
        }),
      };
    });
    setOpenMenuExerciseIdx(null);
  }

  function handleMoveExercise(exIdx: number, delta: -1 | 1) {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = exIdx + delta;
      if (target < 0 || target >= prev.exercises.length) return prev;
      const next = [...prev.exercises];
      const [moved] = next.splice(exIdx, 1);
      if (moved) next.splice(target, 0, moved);
      return {
        ...prev,
        exercises: next.map((ex, idx) => ({ ...ex, position: idx })),
      };
    });
    setOpenMenuExerciseIdx(null);
  }

  function handleRemoveExercise(exIdx: number) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises
          .filter((_, idx) => idx !== exIdx)
          .map((ex, idx) => ({ ...ex, position: idx })),
      };
    });
    setOpenMenuExerciseIdx(null);
  }

  function handleAddExercises(picked: Exercise[]) {
    setDraft((prev) => {
      if (!prev) return prev;
      const startPos = prev.exercises.length;
      const appended = picked.map((ex, idx) =>
        buildInitialExerciseDraft(
          ex,
          startPos + idx,
          3,
          ex.is_cardio ? 15 : 10,
          DEFAULT_REST_SECONDS,
          data.previousByExerciseId[ex.id],
          unitSystem,
        ),
      );
      return {
        ...prev,
        exercises: [...prev.exercises, ...appended],
      };
    });
  }

  function handleDiscardWorkout() {
    clearActiveWorkoutDraft(userId);
    router.push('/workouts');
  }

  async function handleFinishWorkout() {
    if (!draft) return;
    setErrorMsg(null);

    const completedSetsInput = draft.exercises.flatMap((exDraft, exPos) =>
      exDraft.sets
        .filter((s) => s.completed)
        .map((s, setIdx) => ({
          id: s.id,
          exercise_id: exDraft.exercise.id,
          exercise_position: exPos,
          set_index: setIdx,
          reps: s.reps.trim() ? Math.max(0, Math.round(Number(s.reps))) : null,
          weight_kg: parseWeightToKg(s.weight, unitSystem),
          duration_sec: s.durationMin.trim()
            ? Math.max(0, Math.round(Number(s.durationMin) * 60))
            : null,
          distance_m: s.distanceKm.trim()
            ? Math.max(0, Math.round(Number(s.distanceKm) * 1000))
            : null,
          rpe: s.rpe.trim() ? Math.min(10, Math.max(1, Number(s.rpe))) : null,
          is_warmup: s.is_warmup,
        })),
    );

    if (completedSetsInput.length === 0) {
      setErrorMsg('Check off at least one completed set before finishing.');
      return;
    }

    setFinishing(true);
    try {
      const priorMap = new Map(
        Object.entries(data.previousByExerciseId).map(([exId, info]) => [
          exId,
          info.priorWorkingSets.map((s) => ({
            exercise_id: exId,
            weight_kg: s.weightKg,
            reps: s.reps,
            is_warmup: false,
          })),
        ]),
      );

      const { evaluatedSets } = evaluateSessionSets(completedSetsInput, priorMap);

      const exerciseById = new Map(data.exercises.map((e) => [e.id, e]));
      for (const exDraft of draft.exercises) {
        exerciseById.set(exDraft.exercise.id, exDraft.exercise);
      }

      const burnInputs = draft.exercises.map((exDraft, pos) => {
        const exSets = evaluatedSets.filter((s) => s.exercise_position === pos);
        const explicitDurationSec = exSets.reduce(
          (sum, s) => sum + (s.duration_sec ?? 0),
          0,
        );
        const workingSetCount = exSets.filter((s) => !s.is_warmup).length;
        return {
          isCardio: exDraft.exercise.is_cardio,
          met: exDraft.exercise.met,
          explicitDurationSec,
          workingSetCount,
        };
      });

      const finalElapsedSec = Math.max(60, displayElapsedSec);
      const estKcalBurned = estimateWorkoutCaloriesBurned({
        totalDurationSec: finalElapsedSec,
        bodyWeightKg: data.bodyWeightKg,
        exercises: burnInputs,
      });

      const endedAtIso = new Date().toISOString();
      const startedAtIso = new Date(Date.now() - finalElapsedSec * 1000).toISOString();

      await saveWorkoutSessionWithOffline(
        userId,
        {
          id: draft.sessionId,
          template_id: draft.templateId,
          name: draft.name.trim() || 'Workout',
          log_date: draft.logDate,
          started_at: startedAtIso,
          ended_at: endedAtIso,
          notes: draft.notes.trim() || null,
          est_kcal_burned: estKcalBurned,
          sets: evaluatedSets.map((s) => ({
            id: s.id,
            exercise_id: s.exercise_id,
            exercise_position: s.exercise_position,
            set_index: s.set_index,
            reps: s.reps,
            weight_kg: s.weight_kg,
            duration_sec: s.duration_sec,
            distance_m: s.distance_m,
            rpe: s.rpe,
            is_warmup: s.is_warmup,
            is_pr: s.is_pr,
            est_1rm: s.est_1rm,
          })),
        },
        exerciseById,
      );

      clearActiveWorkoutDraft(userId);
      void queryClient.invalidateQueries({ queryKey: ['workouts', userId] });
      router.push(`/workouts/summary/${draft.sessionId}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save workout');
      setFinishing(false);
    }
  }

  if (!draft) {
    return (
      <div className="space-y-4 py-4">
        <div className="h-16 rounded-[20px] bg-muted animate-pulse" />
        <div className="h-44 rounded-[20px] bg-muted animate-pulse" />
      </div>
    );
  }

  const completedSetCount = draft.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
    0,
  );

  return (
    <div className="space-y-4 pb-28">
      {/* Draft Conflict Prompt */}
      {conflictDraft ? (
        <Card className="border-macro-carbs/40 bg-macro-carbs/10 p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-foreground">
            You have an unfinished workout (&ldquo;{conflictDraft.name}&rdquo;).
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setConflictDraft(null)}
            >
              Keep resuming
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const fresh = createDraftFromTemplateOrEmpty(templateIdParam);
                setDraft(fresh);
                saveActiveWorkoutDraft(userId, fresh);
                setConflictDraft(null);
              }}
            >
              Start new instead
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Sticky Active Workout Control Bar */}
      <Card className="sticky top-15 z-30 border border-border/80 bg-card/95 backdrop-blur-md p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/workouts"
              aria-label="Minimize workout"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted"
            >
              <ChevronDown className="h-5 w-5" />
            </Link>

            <div className="min-w-0">
              {editingTitle ? (
                <Input
                  value={draft.name}
                  onChange={(e) =>
                    setDraft((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                  }
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingTitle(false);
                  }}
                  autoFocus
                  className="h-9 text-sm font-bold"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  className="block truncate text-left text-base font-bold text-foreground hover:text-brand-text"
                >
                  {draft.name || 'Workout'}
                </button>
              )}

              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs font-semibold tabular-nums text-brand-text">
                  {formatDurationCompact(displayElapsedSec)}
                </span>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  aria-label={
                    draft.isPaused ? 'Resume workout timer' : 'Pause workout timer'
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-soft text-brand-text"
                >
                  {draft.isPaused ? (
                    <Play className="h-3 w-3 fill-current" />
                  ) : (
                    <Pause className="h-3 w-3 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRestSecondsLeft(DEFAULT_REST_SECONDS)}
                  aria-label="Start 90 second rest timer"
                  className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <Timer className="h-3 w-3" />
                  Rest
                </button>
              </div>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={finishing}
            onClick={() => void handleFinishWorkout()}
            className="h-11 shrink-0 px-5"
          >
            {finishing ? 'Saving...' : 'Finish'}
          </Button>
        </div>
      </Card>

      {errorMsg ? (
        <Card className="border-destructive/40 bg-destructive/10 p-3 flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-destructive">{errorMsg}</p>
          {completedSetCount === 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDiscardWorkout}
              className="h-8 shrink-0 text-destructive hover:bg-destructive/10"
            >
              Discard
            </Button>
          ) : null}
        </Card>
      ) : null}

      {/* Exercise Cards */}
      {draft.exercises.length === 0 ? (
        <Card className="p-6 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Dumbbell className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              Add exercises to begin
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Pick from 214+ movements or create a custom exercise.
            </p>
          </div>
          <Button type="button" onClick={() => setPickerOpen(true)} className="w-full">
            <Plus className="h-4 w-4" />
            Add exercise
          </Button>
        </Card>
      ) : (
        <div className="space-y-3.5">
          {draft.exercises.map((exDraft, exIdx) => {
            const isCardio = exDraft.exercise.is_cardio;
            const prevPerf = data.previousByExerciseId[exDraft.exercise.id];
            const menuOpen = openMenuExerciseIdx === exIdx;
            let workingCounter = 0;

            return (
              <Card key={`${exDraft.exercise.id}-${exIdx}`} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 relative">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate text-base font-bold text-foreground">
                      {exDraft.exercise.name}
                    </h2>
                    <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-text">
                      {formatMuscleLabel(exDraft.exercise.primary_muscle)}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Options for ${exDraft.exercise.name}`}
                    onClick={() =>
                      setOpenMenuExerciseIdx((cur) => (cur === exIdx ? null : exIdx))
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>

                  {menuOpen ? (
                    <div className="absolute right-0 top-10 z-20 w-48 rounded-[16px] border border-border bg-card p-1.5 shadow-xl">
                      <button
                        type="button"
                        disabled={exIdx === 0}
                        onClick={() => handleMoveExercise(exIdx, -1)}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                        Move up
                      </button>
                      <button
                        type="button"
                        disabled={exIdx === draft.exercises.length - 1}
                        onClick={() => handleMoveExercise(exIdx, 1)}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                        Move down
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddSet(exIdx, true)}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-muted"
                      >
                        <Flame className="h-3.5 w-3.5 text-macro-carbs" />
                        Add warm-up set
                      </button>
                      <Link
                        href={`/workouts/exercises/${exDraft.exercise.id}`}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-muted"
                      >
                        <LineChart className="h-3.5 w-3.5 text-brand-text" />
                        View progress
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuExerciseIdx(null);
                          setPendingRemoveExIdx(exIdx);
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs font-medium text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove exercise
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Set Table */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-[36px_1fr_64px_64px_44px] items-center gap-1.5 px-1 text-[11px] font-semibold text-muted-foreground">
                    <span className="text-center">Set</span>
                    <span>Previous</span>
                    <span className="text-center">
                      {isCardio ? 'Min' : weightUnitLabel}
                    </span>
                    <span className="text-center">{isCardio ? 'km' : 'Reps'}</span>
                    <span className="sr-only">Done</span>
                  </div>

                  {exDraft.sets.map((row, setIdx) => {
                    const label = row.is_warmup ? 'W' : String(++workingCounter);
                    const prevText = formatPreviousInline(
                      prevPerf,
                      setIdx,
                      isCardio,
                      unitSystem,
                    );

                    return (
                      <div
                        key={row.id}
                        className={cn(
                          'grid grid-cols-[36px_1fr_64px_64px_44px] items-center gap-1.5 rounded-[14px] px-1 py-1.5 transition-colors',
                          row.completed ? 'bg-primary-soft/60' : '',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateSetRow(exIdx, setIdx, { is_warmup: !row.is_warmup })
                          }
                          title="Tap to toggle warm-up set"
                          aria-label={`Set ${label}, tap to toggle warm-up`}
                          className={cn(
                            'mx-auto flex h-8 w-8 items-center justify-center rounded-[10px] text-xs font-bold transition-colors',
                            row.is_warmup
                              ? 'bg-macro-carbs/20 text-amber-800 dark:text-macro-carbs'
                              : 'bg-muted text-foreground',
                          )}
                        >
                          {label}
                        </button>

                        <div className="min-w-0">
                          <span className="block truncate text-xs text-muted-foreground">
                            {prevText}
                          </span>
                          {row.completed && row.is_pr ? (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-macro-carbs/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-macro-carbs">
                              <Trophy className="h-2.5 w-2.5" />
                              PR
                            </span>
                          ) : null}
                        </div>

                        {isCardio ? (
                          <>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              aria-label="Duration in minutes"
                              value={row.durationMin}
                              onChange={(e) =>
                                updateSetRow(exIdx, setIdx, {
                                  durationMin: e.target.value,
                                })
                              }
                              className="h-10 w-full rounded-[10px] border border-border bg-background px-1 text-center text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald"
                            />
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.1"
                              min={0}
                              aria-label="Distance in km"
                              value={row.distanceKm}
                              onChange={(e) =>
                                updateSetRow(exIdx, setIdx, {
                                  distanceKm: e.target.value,
                                })
                              }
                              className="h-10 w-full rounded-[10px] border border-border bg-background px-1 text-center text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald"
                            />
                          </>
                        ) : (
                          <>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.5"
                              min={0}
                              placeholder="0"
                              aria-label={`Weight in ${weightUnitLabel}`}
                              value={row.weight}
                              onChange={(e) =>
                                updateSetRow(exIdx, setIdx, { weight: e.target.value })
                              }
                              className="h-10 w-full rounded-[10px] border border-border bg-background px-1 text-center text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald"
                            />
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              placeholder="0"
                              aria-label="Reps"
                              value={row.reps}
                              onChange={(e) =>
                                updateSetRow(exIdx, setIdx, { reps: e.target.value })
                              }
                              className="h-10 w-full rounded-[10px] border border-border bg-background px-1 text-center text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-emerald"
                            />
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleSetComplete(exIdx, setIdx)}
                          aria-label={
                            row.completed
                              ? `Uncheck set ${label}`
                              : `Complete set ${label}`
                          }
                          aria-pressed={row.completed}
                          className="mx-auto flex h-11 w-11 items-center justify-center rounded-full active:scale-90 transition-transform"
                        >
                          <span
                            className={cn(
                              'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
                              row.completed
                                ? 'bg-emerald text-[#043927]'
                                : 'border-2 border-border bg-background text-transparent',
                            )}
                          >
                            <Check className="h-4 w-4" strokeWidth={2.5} />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleAddSet(exIdx, false)}
                  className="flex min-h-[42px] w-full items-center justify-center gap-1 rounded-full bg-muted/70 text-xs font-semibold text-brand-text hover:bg-muted transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add set
                </button>
              </Card>
            );
          })}

          <Button
            type="button"
            variant="secondary"
            onClick={() => setPickerOpen(true)}
            className="w-full"
          >
            <Plus className="h-4 w-4" />
            Add exercise
          </Button>

          <button
            type="button"
            onClick={() => setConfirmDiscardOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-center text-xs font-semibold text-destructive hover:underline"
          >
            Discard workout
          </button>
        </div>
      )}

      {/* Floating Rest Timer Chip */}
      {restSecondsLeft !== null ? (
        <div className="fixed bottom-22 left-0 right-0 z-40 mx-auto max-w-md px-4">
          <div className="flex items-center justify-between gap-2 rounded-full bg-foreground px-3.5 py-2 text-background shadow-2xl">
            <div className="flex items-center gap-2 pl-1">
              <span className="h-2 w-2 rounded-full bg-emerald animate-pulse" />
              <span className="text-sm font-semibold tabular-nums">
                {restSecondsLeft === 0 ? (
                  <span className="text-emerald">Rest complete!</span>
                ) : (
                  <>
                    Rest{' '}
                    <span className="text-emerald">
                      {formatDurationCompact(restSecondsLeft)}
                    </span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setRestSecondsLeft((prev) => Math.max(0, (prev ?? 0) - 15))
                }
                className="h-9 rounded-full bg-background/15 px-3 text-xs font-semibold hover:bg-background/25"
              >
                -15
              </button>
              <button
                type="button"
                onClick={() => setRestSecondsLeft((prev) => (prev ?? 0) + 15)}
                className="h-9 rounded-full bg-background/15 px-3 text-xs font-semibold hover:bg-background/25"
              >
                +15
              </button>
              <button
                type="button"
                onClick={() => setRestSecondsLeft(null)}
                className="ml-0.5 h-9 rounded-full bg-emerald px-3.5 text-xs font-bold text-[#043927]"
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ExercisePickerSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        userId={userId}
        exercises={data.exercises}
        alreadyAddedIds={new Set(draft.exercises.map((e) => e.exercise.id))}
        onExerciseCreated={(ex) => {
          const prev =
            queryClient.getQueryData<WorkoutsOverviewData>(['workouts', userId]) ?? data;
          const next: WorkoutsOverviewData = {
            ...prev,
            exercises: [...prev.exercises, ex].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
          };
          queryClient.setQueryData(['workouts', userId], next);
          saveWorkoutsSnapshot(userId, next);
        }}
        onConfirmSelection={handleAddExercises}
      />

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard this workout?"
        description="Your logged sets and elapsed timer for this in-progress session will be cleared."
        confirmLabel="Discard"
        icon="warning"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          handleDiscardWorkout();
        }}
        onClose={() => setConfirmDiscardOpen(false)}
      />

      <ConfirmDialog
        open={pendingRemoveExIdx !== null}
        title="Remove exercise?"
        description="Remove this exercise and its sets from the current workout?"
        confirmLabel="Remove"
        onConfirm={() => {
          if (pendingRemoveExIdx !== null) {
            handleRemoveExercise(pendingRemoveExIdx);
          }
          setPendingRemoveExIdx(null);
        }}
        onClose={() => setPendingRemoveExIdx(null)}
      />
    </div>
  );
}
