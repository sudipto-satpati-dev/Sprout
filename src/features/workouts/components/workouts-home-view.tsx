'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Dumbbell,
  ListChecks,
  Loader2,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type WheelEvent,
} from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TemplateBuilderSheet } from '@/features/workouts/components/template-builder-sheet';
import { computeNextSuggestedTemplate } from '@/features/workouts/normalizers';
import {
  deleteWorkoutTemplateWithOffline,
  getWorkoutsOverviewClient,
  readActiveWorkoutDraftRaw,
  saveWorkoutsSnapshot,
  upsertWorkoutTemplateWithOffline,
} from '@/features/workouts/queries';
import { resolveStarterTemplates } from '@/features/workouts/starter-templates';
import type {
  ActiveWorkoutDraft,
  WorkoutTemplateWithExercises,
  WorkoutsOverviewData,
} from '@/features/workouts/types';
import {
  formatFriendlyDate,
  formatMuscleLabel,
  getShortWeekdayLabel,
  getWeekDates,
  kgToLb,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { Exercise, UnitSystem } from '@/types';

interface WorkoutsHomeViewProps {
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  fallbackBodyWeightKg: number | null;
  initialData: WorkoutsOverviewData;
}

function formatVolume(volumeKg: number, unitSystem: UnitSystem): string {
  if (unitSystem === 'imperial') {
    return `${Math.round(kgToLb(volumeKg, 0)).toLocaleString()} lb`;
  }
  return `${Math.round(volumeKg).toLocaleString()} kg`;
}

export function WorkoutsHomeView({
  userId,
  todayIso,
  unitSystem,
  fallbackBodyWeightKg,
  initialData,
}: WorkoutsHomeViewProps) {
  const queryClient = useQueryClient();
  const [builderOpen, setBuilderOpen] = useState(false);
  const [confirmDeleteTemplateId, setConfirmDeleteTemplateId] = useState<string | null>(
    null,
  );
  const [deletingTemplateId, setDeletingTemplateId] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] =
    useState<WorkoutTemplateWithExercises | null>(null);
  const [seedingStarters, setSeedingStarters] = useState(false);
  const [starterError, setStarterError] = useState<string | null>(null);

  const rawDraft = useSyncExternalStore(
    () => () => {},
    () => readActiveWorkoutDraftRaw(userId),
    () => null,
  );
  const activeDraft = useMemo<ActiveWorkoutDraft | null>(() => {
    if (!rawDraft) return null;
    try {
      return JSON.parse(rawDraft) as ActiveWorkoutDraft;
    } catch {
      return null;
    }
  }, [rawDraft]);

  useEffect(() => {
    saveWorkoutsSnapshot(userId, initialData);
  }, [userId, initialData]);

  const workoutsQuery = useQuery({
    queryKey: ['workouts', userId],
    queryFn: () => getWorkoutsOverviewClient(userId, todayIso, fallbackBodyWeightKg),
    initialData,
    staleTime: 30 * 1000,
  });

  const data = workoutsQuery.data ?? initialData;

  const nextTemplate = useMemo(
    () => computeNextSuggestedTemplate(data.templates, data.sessions),
    [data.templates, data.sessions],
  );

  const weekDates = useMemo(() => getWeekDates(todayIso), [todayIso]);

  const weekSummary = useMemo(() => {
    const weekSet = new Set(weekDates);
    const weekSessions = data.sessions.filter((s) => weekSet.has(s.log_date));
    const loggedDates = new Set(weekSessions.map((s) => s.log_date));
    const totalVolumeKg = weekSessions.reduce((sum, s) => sum + s.totalVolumeKg, 0);
    return {
      count: weekSessions.length,
      goal: data.weeklyWorkoutGoal,
      loggedDates,
      totalVolumeKg,
    };
  }, [data.sessions, data.weeklyWorkoutGoal, weekDates]);

  const nextTemplateMuscles = useMemo(() => {
    if (!nextTemplate) return [];
    const set = new Set<string>();
    for (const item of nextTemplate.exercises) {
      set.add(formatMuscleLabel(item.exercise.primary_muscle));
    }
    return Array.from(set).slice(0, 4);
  }, [nextTemplate]);

  const estimatedMinutes = useMemo(() => {
    if (!nextTemplate) return 45;
    const totalSets = nextTemplate.exercises.reduce(
      (sum, item) => sum + item.target_sets,
      0,
    );
    return Math.max(20, Math.round(totalSets * 2.8));
  }, [nextTemplate]);

  async function handleLoadStarterTemplates() {
    setSeedingStarters(true);
    setStarterError(null);
    try {
      const resolved = resolveStarterTemplates(data.exercises);
      const exerciseById = new Map(data.exercises.map((e) => [e.id, e]));
      const created: WorkoutTemplateWithExercises[] = [];
      for (const tpl of resolved) {
        const { template } = await upsertWorkoutTemplateWithOffline(
          userId,
          tpl,
          exerciseById,
        );
        created.push(template);
      }

      const nextData: WorkoutsOverviewData = {
        ...data,
        templates: [...data.templates, ...created],
      };
      queryClient.setQueryData(['workouts', userId], nextData);
      saveWorkoutsSnapshot(userId, nextData);
    } catch (err) {
      setStarterError(
        err instanceof Error ? err.message : 'Could not add starter templates',
      );
    } finally {
      setSeedingStarters(false);
    }
  }

  function handleExerciseCreated(ex: Exercise) {
    const prev =
      queryClient.getQueryData<WorkoutsOverviewData>(['workouts', userId]) ?? data;
    const next: WorkoutsOverviewData = {
      ...prev,
      exercises: [...prev.exercises, ex].sort((a, b) => a.name.localeCompare(b.name)),
    };
    queryClient.setQueryData(['workouts', userId], next);
    saveWorkoutsSnapshot(userId, next);
  }

  function handleTemplateSaved(tpl: WorkoutTemplateWithExercises) {
    const prev =
      queryClient.getQueryData<WorkoutsOverviewData>(['workouts', userId]) ?? data;
    const exists = prev.templates.some((t) => t.id === tpl.id);
    const nextTemplates = exists
      ? prev.templates.map((t) => (t.id === tpl.id ? tpl : t))
      : [...prev.templates, tpl];
    const next: WorkoutsOverviewData = { ...prev, templates: nextTemplates };
    queryClient.setQueryData(['workouts', userId], next);
    saveWorkoutsSnapshot(userId, next);
  }

  function handleTemplateDeleted(templateId: string) {
    const prev =
      queryClient.getQueryData<WorkoutsOverviewData>(['workouts', userId]) ?? data;
    const next: WorkoutsOverviewData = {
      ...prev,
      templates: prev.templates.filter((t) => t.id !== templateId),
    };
    queryClient.setQueryData(['workouts', userId], next);
    saveWorkoutsSnapshot(userId, next);
  }

  async function handleConfirmDeleteTemplate(templateId: string) {
    setDeletingTemplateId(templateId);
    try {
      await deleteWorkoutTemplateWithOffline(userId, templateId);
      handleTemplateDeleted(templateId);
      setConfirmDeleteTemplateId(null);
    } finally {
      setDeletingTemplateId(null);
    }
  }

  function handleHorizontalWheel(e: WheelEvent<HTMLDivElement>) {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  }

  return (
    <div className="space-y-5 pb-4">
      {/* Quick Navigation Pills */}
      <div className="flex items-center gap-2">
        <Link
          href="/workouts/exercises"
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
        >
          <BookOpen className="h-3.5 w-3.5 text-brand-text" />
          Exercises ({data.exercises.length})
        </Link>
        <Link
          href="/workouts/history"
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
        >
          <BarChart3 className="h-3.5 w-3.5 text-brand-text" />
          History &amp; volume
        </Link>
      </div>

      {/* Resume In-Progress Workout Banner */}
      {activeDraft ? (
        <Card className="border-emerald/40 bg-primary-soft/50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-brand-text">
                Workout in progress
              </p>
              <p className="truncate text-base font-bold text-foreground">
                {activeDraft.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {activeDraft.exercises.length}{' '}
                {activeDraft.exercises.length === 1 ? 'exercise' : 'exercises'}
              </p>
            </div>
            <Button asChild size="sm" className="shrink-0">
              <Link href="/workouts/active">
                <Play className="h-3.5 w-3.5 fill-current" />
                Resume
              </Link>
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Hero Card: Next Up */}
      {nextTemplate ? (
        <Card className="bg-gradient-to-br from-card to-primary-soft/30 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-brand-text">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
                Next up
              </span>
              <h2 className="truncate text-2xl font-bold tracking-tight text-foreground">
                {nextTemplate.name}
              </h2>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-brand-text">
              <Dumbbell className="h-5 w-5" />
            </div>
          </div>

          {nextTemplateMuscles.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {nextTemplateMuscles.map((muscle) => (
                <span
                  key={muscle}
                  className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
                >
                  {muscle}
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-brand-text" />~{estimatedMinutes} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ListChecks className="h-4 w-4 text-brand-text" />
              {nextTemplate.exercises.length}{' '}
              {nextTemplate.exercises.length === 1 ? 'exercise' : 'exercises'}
            </span>
          </div>

          <Button asChild className="w-full fab-shadow">
            <Link href={`/workouts/active?template=${nextTemplate.id}`}>
              <Play className="h-4 w-4 fill-current" />
              Start workout
            </Link>
          </Button>
        </Card>
      ) : (
        <Card className="bg-gradient-to-br from-card to-primary-soft/30 p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="mb-1.5 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-brand-text">
                <Sparkles className="h-3.5 w-3.5" />
                Ready when you are
              </span>
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Start your first workout
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Load classic Push, Pull, Legs &amp; Full Body routines or start an empty
                session.
              </p>
            </div>
          </div>

          {starterError ? (
            <p className="rounded-[12px] bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {starterError}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Button
              type="button"
              onClick={() => void handleLoadStarterTemplates()}
              disabled={seedingStarters}
              className="w-full"
            >
              <Sparkles className="h-4 w-4" />
              {seedingStarters ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Adding...
                </>
              ) : (
                'Add starter templates'
              )}
            </Button>
            <Button asChild variant="secondary" className="w-full">
              <Link href="/workouts/active?fresh=1">
                <Plus className="h-4 w-4" />
                Empty workout
              </Link>
            </Button>
          </div>
        </Card>
      )}

      {/* Quick Start Row */}
      <section
        aria-label="Quick start"
        className="flex items-center justify-between gap-3"
      >
        <div>
          <h3 className="text-sm font-bold text-foreground">Quick start</h3>
          <p className="text-xs text-muted-foreground">Log exercises as you go</p>
        </div>
        <Button asChild variant="outline" size="sm" className="min-h-[44px] px-4">
          <Link href="/workouts/active?fresh=1">
            <Plus className="h-4 w-4 text-brand-text" />
            Empty workout
          </Link>
        </Button>
      </section>

      {/* My Templates */}
      <section aria-label="My templates" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">My templates</h3>
          <span className="text-xs font-medium text-muted-foreground">
            {data.templates.length} saved
          </span>
        </div>

        <div
          onWheel={handleHorizontalWheel}
          className="flex gap-3 overflow-x-auto touch-pan-x pb-1 no-scrollbar -mx-4 px-4"
        >
          {data.templates.map((tpl) => {
            const isConfirmingDelete = confirmDeleteTemplateId === tpl.id;
            const isDeleting = deletingTemplateId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="relative flex min-w-[164px] flex-col justify-between gap-3 rounded-[20px] border border-border/70 bg-card p-4 ambient-card"
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-brand-text">
                    <Zap className="h-4 w-4" />
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteTemplateId(null);
                        setEditingTemplate(tpl);
                        setBuilderOpen(true);
                      }}
                      aria-label={`Edit ${tpl.name} template`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteTemplateId((cur) =>
                          cur === tpl.id ? null : tpl.id,
                        )
                      }
                      aria-label={`Delete ${tpl.name} template`}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isConfirmingDelete ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-foreground">
                      Delete {tpl.name}?
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleConfirmDeleteTemplate(tpl.id)}
                        className="flex-1 rounded-full bg-destructive px-2.5 py-1.5 text-[11px] font-semibold text-destructive-foreground disabled:opacity-50"
                      >
                        {isDeleting ? '...' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteTemplateId(null)}
                        className="flex-1 rounded-full bg-muted px-2.5 py-1.5 text-[11px] font-semibold text-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <Link
                    href={`/workouts/active?template=${tpl.id}`}
                    className="block group"
                  >
                    <p className="truncate text-sm font-bold text-foreground group-hover:text-brand-text">
                      {tpl.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {tpl.exercises.length}{' '}
                      {tpl.exercises.length === 1 ? 'exercise' : 'exercises'}
                    </p>
                  </Link>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setBuilderOpen(true);
            }}
            className="flex min-w-[144px] flex-col justify-between gap-3 rounded-[20px] border-2 border-dashed border-border bg-primary-soft/20 p-4 text-left hover:bg-primary-soft/40 transition-colors active:scale-98"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-card text-brand-text shadow-xs">
              <Plus className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-brand-text">+ New template</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Create routine</p>
            </div>
          </button>
        </div>
      </section>

      {/* This Week Card */}
      <section aria-label="This week" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">This week</h3>
          <Link
            href="/workouts/history"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-text hover:underline"
          >
            Muscle volume
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <Card className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-lg font-bold text-foreground">
                {weekSummary.count} of {weekSummary.goal} workouts
              </p>
              <p className="text-xs text-muted-foreground">Weekly consistency</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-brand-text">
                {formatVolume(weekSummary.totalVolumeKg, unitSystem)}
              </p>
              <p className="text-xs text-muted-foreground">Total volume</p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 border-t border-border/60 pt-3">
            {weekDates.map((iso) => {
              const hasWorkout = weekSummary.loggedDates.has(iso);
              const isToday = iso === todayIso;
              return (
                <div key={iso} className="flex flex-col items-center gap-1.5">
                  <div
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
                      hasWorkout
                        ? 'bg-emerald text-[#043927]'
                        : isToday
                          ? 'border-2 border-emerald bg-primary-soft text-brand-text'
                          : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {hasWorkout ? (
                      <Check className="h-4 w-4" strokeWidth={2.5} />
                    ) : (
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          isToday ? 'bg-emerald' : 'bg-muted-foreground/40',
                        )}
                      />
                    )}
                  </div>
                  <span
                    className={cn(
                      'text-[11px] font-medium',
                      isToday ? 'font-bold text-brand-text' : 'text-muted-foreground',
                    )}
                  >
                    {getShortWeekdayLabel(iso)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </section>

      {/* Recent Sessions */}
      <section aria-label="Recent sessions" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">Recent sessions</h3>
          <Link
            href="/workouts/history"
            className="inline-flex min-h-[36px] items-center px-2 text-xs font-semibold text-brand-text hover:underline"
          >
            See all
          </Link>
        </div>

        {data.sessions.length === 0 ? (
          <Card className="p-5 text-center space-y-2.5">
            <Image
              src="/empty-states/no-workouts-yet.png"
              alt="No workouts logged yet"
              width={112}
              height={112}
              className="mx-auto h-24 w-24 object-contain"
            />
            <p className="text-sm font-semibold text-foreground">
              No workouts logged yet
            </p>
            <p className="text-xs text-muted-foreground">
              Start a template or empty workout above to track sets, 1RM, and PRs.
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {data.sessions.slice(0, 4).map((session) => {
              const durationMin = Math.max(1, Math.round(session.durationSec / 60));
              return (
                <Link
                  key={session.id}
                  href={`/workouts/summary/${session.id}`}
                  className="block"
                >
                  <Card className="flex items-center justify-between gap-3 p-4 hover:bg-muted/30 transition-colors">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">
                        {session.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatFriendlyDate(session.log_date, todayIso)} · {durationMin}{' '}
                        min
                        {session.totalVolumeKg > 0
                          ? ` · ${formatVolume(session.totalVolumeKg, unitSystem)}`
                          : ''}
                      </p>
                    </div>

                    {session.prCount > 0 ? (
                      <Badge variant="amber" className="shrink-0">
                        <Trophy className="h-3 w-3" />
                        {session.prCount} {session.prCount === 1 ? 'PR' : 'PRs'}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="shrink-0">
                        Completed
                      </Badge>
                    )}
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {builderOpen ? (
        <TemplateBuilderSheet
          key={editingTemplate?.id ?? 'new'}
          open={builderOpen}
          onClose={() => setBuilderOpen(false)}
          userId={userId}
          exercises={data.exercises}
          initialTemplate={editingTemplate}
          onExerciseCreated={handleExerciseCreated}
          onSaved={handleTemplateSaved}
          onDeleted={handleTemplateDeleted}
        />
      ) : null}
    </div>
  );
}
