'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  PartyPopper,
  Star,
  Trophy,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  readWorkoutsSnapshot,
  readWorkoutsSnapshotRaw,
  upsertWorkoutTemplateWithOffline,
} from '@/features/workouts/queries';
import type {
  WorkoutSessionSummary,
  WorkoutSetWithExercise,
  WorkoutsOverviewData,
} from '@/features/workouts/types';
import {
  DEFAULT_REST_SECONDS,
  estimate1RM,
  formatFriendlyDate,
  formatMuscleLabel,
  kgToLb,
} from '@/lib/nutrition';
import type { Exercise, UnitSystem } from '@/types';

interface WorkoutSummaryViewProps {
  userId: string;
  sessionId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  initialSession: WorkoutSessionSummary | null;
}

function formatWeight(kg: number | null, unitSystem: UnitSystem): string {
  if (kg === null || kg <= 0) return 'BW';
  if (unitSystem === 'imperial') return `${kgToLb(kg, 1)} lb`;
  return `${Math.round(kg * 10) / 10} kg`;
}

function formatVolume(volumeKg: number, unitSystem: UnitSystem): string {
  if (unitSystem === 'imperial') {
    return `${Math.round(kgToLb(volumeKg, 0)).toLocaleString()} lb`;
  }
  return `${Math.round(volumeKg).toLocaleString()} kg`;
}

export function WorkoutSummaryView({
  userId,
  sessionId,
  todayIso,
  unitSystem,
  initialSession,
}: WorkoutSummaryViewProps) {
  const queryClient = useQueryClient();
  const [templateSaved, setTemplateSaved] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const rawSnapshot = useSyncExternalStore(
    () => () => {},
    () => (initialSession ? null : readWorkoutsSnapshotRaw(userId)),
    () => null,
  );

  const session = useMemo<WorkoutSessionSummary | null>(() => {
    if (initialSession) return initialSession;
    if (!rawSnapshot) return null;
    try {
      const snap = JSON.parse(rawSnapshot) as WorkoutsOverviewData;
      return snap.sessions.find((s) => s.id === sessionId) ?? null;
    } catch {
      return null;
    }
  }, [initialSession, rawSnapshot, sessionId]);

  const bestPrByExercise = useMemo(() => {
    if (!session) return [];
    const map = new Map<string, WorkoutSetWithExercise>();
    for (const s of session.sets) {
      if (!s.is_pr || s.is_warmup) continue;
      const e1rm =
        s.est_1rm ?? estimate1RM(s.weight_kg ?? 0, s.reps ?? 0);
      const existing = map.get(s.exercise_id);
      const existing1rm = existing
        ? (existing.est_1rm ??
          estimate1RM(existing.weight_kg ?? 0, existing.reps ?? 0))
        : -1;
      if (!existing || e1rm > existing1rm) {
        map.set(s.exercise_id, s);
      }
    }
    return Array.from(map.values());
  }, [session]);

  const exerciseSummaries = useMemo(() => {
    if (!session) return [];
    const grouped = new Map<
      string,
      { exerciseId: string; name: string; muscle: string; sets: WorkoutSetWithExercise[] }
    >();
    for (const s of session.sets) {
      const key = `${s.exercise_position}-${s.exercise_id}`;
      const cur = grouped.get(key) ?? {
        exerciseId: s.exercise_id,
        name: s.exercise?.name ?? 'Exercise',
        muscle: s.exercise?.primary_muscle ?? 'full_body',
        sets: [],
      };
      cur.sets.push(s);
      grouped.set(key, cur);
    }
    return Array.from(grouped.values());
  }, [session]);

  async function handleSaveAsTemplate() {
    if (!session || savingTemplate || templateSaved) return;
    setSavingTemplate(true);
    setTemplateError(null);
    try {
      const snap = readWorkoutsSnapshot(userId);
      const exerciseById = new Map<string, Exercise>();
      for (const ex of snap?.exercises ?? []) {
        exerciseById.set(ex.id, ex);
      }
      for (const s of session.sets) {
        if (s.exercise) exerciseById.set(s.exercise.id, s.exercise);
      }

      const items = exerciseSummaries.map((group, idx) => {
        const working = group.sets.filter((s) => !s.is_warmup);
        const avgReps =
          working.length > 0
            ? Math.round(
                working.reduce((sum, s) => sum + (s.reps ?? 10), 0) / working.length,
              )
            : 10;
        return {
          exercise_id: group.exerciseId,
          position: idx,
          target_sets: Math.max(1, working.length || group.sets.length),
          target_reps_min: Math.max(1, avgReps),
          target_reps_max: Math.max(1, avgReps + 2),
          rest_seconds: DEFAULT_REST_SECONDS,
        };
      });

      await upsertWorkoutTemplateWithOffline(
        userId,
        {
          name: session.name,
          notes: session.notes,
          exercises: items,
        },
        exerciseById,
      );
      void queryClient.invalidateQueries({ queryKey: ['workouts', userId] });
      setTemplateSaved(true);
    } catch (err) {
      setTemplateError(err instanceof Error ? err.message : 'Could not save template');
    } finally {
      setSavingTemplate(false);
    }
  }

  if (!session) {
    return (
      <Card className="p-6 text-center space-y-3">
        <h2 className="text-lg font-bold text-foreground">Workout not found</h2>
        <p className="text-xs text-muted-foreground">
          This session may have been deleted or not synced yet.
        </p>
        <Button asChild className="w-full">
          <Link href="/workouts">Back to Workouts</Link>
        </Button>
      </Card>
    );
  }

  const durationMin = Math.max(1, Math.round(session.durationSec / 60));

  return (
    <div className="relative space-y-6 pb-8 overflow-hidden">
      {/* Subtle Celebration Confetti Dots */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden"
      >
        <span className="absolute top-6 left-8 h-2.5 w-2.5 rounded-full bg-emerald/60" />
        <span className="absolute top-12 right-10 h-1.5 w-3 rotate-45 rounded-full bg-macro-carbs/70" />
        <span className="absolute top-20 left-16 h-2 w-2 rounded-full bg-sky/60" />
        <span className="absolute top-4 right-24 h-2 w-2 rounded-full bg-coral/60" />
        <span className="absolute top-28 right-12 h-1.5 w-2.5 -rotate-12 rounded-full bg-emerald/50" />
      </div>

      {/* Celebration Header */}
      <header className="relative z-10 flex flex-col items-center pt-2 text-center">
        <div className="relative mb-4">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald/20 to-macro-carbs/20 shadow-xs">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald text-[#043927] shadow-md">
              <PartyPopper className="h-7 w-7" />
            </div>
          </div>
          <div className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-macro-carbs text-white shadow-xs">
            <Star className="h-4 w-4 fill-current" />
          </div>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {bestPrByExercise.length > 0 ? 'New PRs unlocked!' : 'Great session!'}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {session.name} · {formatFriendlyDate(session.log_date, todayIso)}
        </p>
      </header>

      {/* 2x2 Stats Grid */}
      <section aria-label="Workout statistics" className="grid grid-cols-2 gap-3">
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-brand-text">
            <Clock className="h-4 w-4" />
            <span className="text-xs font-medium text-muted-foreground">Duration</span>
          </div>
          <p className="text-xl font-bold text-foreground">{durationMin} min</p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-macro-protein">
            <Dumbbell className="h-4 w-4" />
            <span className="text-xs font-medium text-muted-foreground">Volume</span>
          </div>
          <p className="text-xl font-bold text-foreground">
            {formatVolume(session.totalVolumeKg, unitSystem)}
          </p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-sky">
            <Layers className="h-4 w-4" />
            <span className="text-xs font-medium text-muted-foreground">Sets</span>
          </div>
          <p className="text-xl font-bold text-foreground">{session.totalSets}</p>
        </Card>

        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-macro-carbs">
            <Flame className="h-4 w-4" />
            <span className="text-xs font-medium text-muted-foreground">
              Est. calories
            </span>
          </div>
          <p className="text-xl font-bold text-foreground">
            {session.est_kcal_burned ?? 0} kcal
          </p>
        </Card>
      </section>

      {/* New PRs Section */}
      {bestPrByExercise.length > 0 ? (
        <section aria-label="New personal records" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-foreground">New PRs</h3>
            <span className="text-xs font-semibold text-brand-text">Nice work!</span>
          </div>

          <div className="space-y-2.5">
            {bestPrByExercise.map((prSet) => {
              const e1rm =
                prSet.est_1rm ?? estimate1RM(prSet.weight_kg ?? 0, prSet.reps ?? 0);
              return (
                <Link
                  key={prSet.id}
                  href={`/workouts/exercises/${prSet.exercise_id}`}
                  className="block"
                >
                  <Card className="flex items-center gap-3.5 border-macro-carbs/40 p-4 hover:bg-muted/30 transition-colors">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-macro-carbs/15 text-macro-carbs">
                      <Trophy className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-foreground">
                          {prSet.exercise?.name ?? 'Exercise'}
                        </p>
                        <Badge variant="emerald">New PR</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatWeight(prSet.weight_kg, unitSystem)} × {prSet.reps ?? 0}
                        {e1rm > 0
                          ? ` · Est. 1RM: ${formatWeight(e1rm, unitSystem)}`
                          : ''}
                      </p>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Muscle Groups Worked */}
      {session.musclesWorked.length > 0 ? (
        <section aria-label="Muscle groups worked" className="space-y-2.5">
          <h3 className="text-base font-bold text-foreground">Muscle groups worked</h3>
          <div className="flex flex-wrap gap-2">
            {session.musclesWorked.map((m) => (
              <span
                key={m}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground shadow-2xs"
              >
                {formatMuscleLabel(m)}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {/* Exercise Breakdown */}
      <section aria-label="Session exercises" className="space-y-2.5">
        <h3 className="text-base font-bold text-foreground">Exercises logged</h3>
        <div className="space-y-2">
          {exerciseSummaries.map((group) => (
            <Link
              key={`${group.exerciseId}-${group.name}`}
              href={`/workouts/exercises/${group.exerciseId}`}
              className="block"
            >
              <Card className="p-3.5 hover:bg-muted/30 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-foreground">{group.name}</p>
                  <span className="text-xs text-muted-foreground">
                    {group.sets.length} {group.sets.length === 1 ? 'set' : 'sets'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {group.sets
                    .map((s) =>
                      s.duration_sec
                        ? `${Math.round(s.duration_sec / 60)}m`
                        : `${formatWeight(s.weight_kg, unitSystem)} × ${s.reps ?? 0}${s.is_warmup ? ' (W)' : ''}`,
                    )
                    .join(', ')}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Share with Group Preview (Phase 8) */}
      <Card className="flex items-center justify-between gap-3 p-4 opacity-80">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Share with group</p>
            <p className="text-xs text-muted-foreground">
              Accountability circles arrive in Phase 8
            </p>
          </div>
        </div>
        <Badge variant="outline">Phase 8</Badge>
      </Card>

      {templateError ? (
        <p className="rounded-[12px] bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {templateError}
        </p>
      ) : null}

      {/* Actions */}
      <div className="space-y-2.5 pt-2">
        <Button
          type="button"
          variant="secondary"
          disabled={savingTemplate || templateSaved}
          onClick={() => void handleSaveAsTemplate()}
          className="w-full"
        >
          {templateSaved ? (
            <>
              <Check className="h-4 w-4" />
              Saved as template
            </>
          ) : savingTemplate ? (
            'Saving template...'
          ) : (
            'Save as template'
          )}
        </Button>

        <Button asChild className="w-full fab-shadow">
          <Link href="/workouts">Done</Link>
        </Button>
      </div>
    </div>
  );
}
