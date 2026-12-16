'use client';

import { emitActivityEventClient } from '@/features/groups/activity';
import {
  buildExerciseProgressData,
  buildPreviousPerformanceMap,
  buildTemplatesWithExercises,
  buildWorkoutSessionSummaries,
  normalizeExerciseRow,
  resolveWeeklyWorkoutGoal,
} from '@/features/workouts/normalizers';
import {
  customExerciseSchema,
  saveWorkoutSessionSchema,
  workoutTemplateFormSchema,
  type CustomExerciseInput,
  type SaveWorkoutSessionInput,
  type WorkoutTemplateFormInput,
} from '@/features/workouts/schemas';
import type {
  ActiveWorkoutDraft,
  ExerciseProgressData,
  WorkoutSessionSummary,
  WorkoutTemplateWithExercises,
  WorkoutsOverviewData,
} from '@/features/workouts/types';
import { shiftIsoDate } from '@/lib/nutrition';
import { enqueueMutation } from '@/lib/offline/queue';
import { isLikelyNetworkError } from '@/lib/offline/sync';
import type { QueuedMutation } from '@/lib/offline/types';
import { createClient } from '@/lib/supabase/client';
import { generateUuid } from '@/lib/utils/uuid';
import type {
  Exercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '@/types';

const WORKOUTS_SNAPSHOT_PREFIX = 'sprout_workouts_v1_';
const ACTIVE_WORKOUT_DRAFT_PREFIX = 'sprout_active_workout_v1_';
const WORKOUT_HISTORY_LOOKBACK_DAYS = 365;

function getWorkoutsSnapshotKey(userId: string): string {
  return `${WORKOUTS_SNAPSHOT_PREFIX}${userId}`;
}

function getActiveDraftKey(userId: string): string {
  return `${ACTIVE_WORKOUT_DRAFT_PREFIX}${userId}`;
}

export function saveWorkoutsSnapshot(
  userId: string,
  data: WorkoutsOverviewData,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getWorkoutsSnapshotKey(userId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function readWorkoutsSnapshot(userId: string): WorkoutsOverviewData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getWorkoutsSnapshotKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as WorkoutsOverviewData;
  } catch {
    return null;
  }
}

export function saveActiveWorkoutDraft(
  userId: string,
  draft: ActiveWorkoutDraft,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getActiveDraftKey(userId), JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function readActiveWorkoutDraftRaw(userId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(getActiveDraftKey(userId));
  } catch {
    return null;
  }
}

export function readWorkoutsSnapshotRaw(userId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(getWorkoutsSnapshotKey(userId));
  } catch {
    return null;
  }
}

export function readActiveWorkoutDraft(userId: string): ActiveWorkoutDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getActiveDraftKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as ActiveWorkoutDraft;
  } catch {
    return null;
  }
}

export function clearActiveWorkoutDraft(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getActiveDraftKey(userId));
  } catch {
    // Ignore
  }
}

export async function getWorkoutsOverviewClient(
  userId: string,
  todayIso: string,
  fallbackBodyWeightKg: number | null = null,
): Promise<WorkoutsOverviewData> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (
      readWorkoutsSnapshot(userId) ?? {
        exercises: [],
        templates: [],
        sessions: [],
        previousByExerciseId: {},
        bodyWeightKg: fallbackBodyWeightKg,
        weeklyWorkoutGoal: resolveWeeklyWorkoutGoal(null),
      }
    );
  }

  const supabase = createClient();
  const sinceIso = shiftIsoDate(todayIso, -WORKOUT_HISTORY_LOOKBACK_DAYS);

  try {
    const [exercisesRes, templatesRes, sessionsRes, latestWeightRes] = await Promise.all([
      supabase.from('exercises').select('*').order('name', { ascending: true }),
      supabase
        .from('workout_templates')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase
        .from('workout_sessions')
        .select('*')
        .eq('user_id', userId)
        .gte('log_date', sinceIso)
        .order('log_date', { ascending: false })
        .order('started_at', { ascending: false }),
      supabase
        .from('weight_logs')
        .select('weight_kg')
        .eq('user_id', userId)
        .order('log_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (exercisesRes.error) throw new Error(exercisesRes.error.message);
    if (templatesRes.error) throw new Error(templatesRes.error.message);
    if (sessionsRes.error) throw new Error(sessionsRes.error.message);

    const exercises = (exercisesRes.data ?? []).map((row) =>
      normalizeExerciseRow(row as Exercise),
    );
    const exerciseById = new Map<string, Exercise>(exercises.map((e) => [e.id, e]));

    const templates = (templatesRes.data ?? []) as WorkoutTemplate[];
    const templateIds = templates.map((t) => t.id);

    const sessions = (sessionsRes.data ?? []) as WorkoutSession[];
    const sessionIds = sessions.map((s) => s.id);

    const [tplExRes, setsRes] = await Promise.all([
      templateIds.length > 0
        ? supabase
            .from('workout_template_exercises')
            .select('*')
            .in('template_id', templateIds)
            .order('position', { ascending: true })
        : Promise.resolve({ data: [] as WorkoutTemplateExercise[], error: null }),
      sessionIds.length > 0
        ? supabase
            .from('workout_sets')
            .select('*')
            .eq('user_id', userId)
            .in('session_id', sessionIds)
            .order('exercise_position', { ascending: true })
            .order('set_index', { ascending: true })
        : Promise.resolve({ data: [] as WorkoutSet[], error: null }),
    ]);

    if (tplExRes.error) throw new Error(tplExRes.error.message);
    if (setsRes.error) throw new Error(setsRes.error.message);

    const templatesWithExercises = buildTemplatesWithExercises(
      templates,
      (tplExRes.data ?? []) as WorkoutTemplateExercise[],
      exerciseById,
    );

    const sessionSummaries = buildWorkoutSessionSummaries(
      sessions,
      (setsRes.data ?? []) as WorkoutSet[],
      exerciseById,
    );

    const data: WorkoutsOverviewData = {
      exercises,
      templates: templatesWithExercises,
      sessions: sessionSummaries,
      previousByExerciseId: buildPreviousPerformanceMap(sessionSummaries),
      bodyWeightKg:
        latestWeightRes.data?.weight_kg !== undefined &&
        latestWeightRes.data?.weight_kg !== null
          ? Number(latestWeightRes.data.weight_kg)
          : fallbackBodyWeightKg,
      weeklyWorkoutGoal: resolveWeeklyWorkoutGoal(null),
    };

    saveWorkoutsSnapshot(userId, data);
    return data;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      const cached = readWorkoutsSnapshot(userId);
      if (cached) return cached;
    }
    throw err;
  }
}

async function executeOrEnqueueWorkoutMutation(
  mutationBody:
    | {
        userId: string;
        kind: 'create_custom_exercise';
        payload: Extract<QueuedMutation, { kind: 'create_custom_exercise' }>['payload'];
      }
    | {
        userId: string;
        kind: 'upsert_workout_template';
        payload: Extract<QueuedMutation, { kind: 'upsert_workout_template' }>['payload'];
      }
    | {
        userId: string;
        kind: 'delete_workout_template';
        payload: Extract<QueuedMutation, { kind: 'delete_workout_template' }>['payload'];
      }
    | {
        userId: string;
        kind: 'save_workout_session';
        payload: Extract<QueuedMutation, { kind: 'save_workout_session' }>['payload'];
      }
    | {
        userId: string;
        kind: 'delete_workout_session';
        payload: Extract<QueuedMutation, { kind: 'delete_workout_session' }>['payload'];
      },
  onlineFn: () => Promise<void>,
): Promise<boolean> {
  const queueIt = async () => {
    await enqueueMutation({
      ...mutationBody,
      id: generateUuid(),
      createdAt: new Date().toISOString(),
      retryCount: 0,
    } as QueuedMutation);
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await queueIt();
    return true;
  }

  try {
    await onlineFn();
    return false;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      await queueIt();
      return true;
    }
    throw err;
  }
}

export async function createCustomExerciseWithOffline(
  userId: string,
  rawInput: CustomExerciseInput,
): Promise<{ exercise: Exercise; queued: boolean }> {
  const parsed = customExerciseSchema.parse(rawInput);
  const exerciseId = generateUuid();
  const nowIso = new Date().toISOString();

  const exercise: Exercise = {
    id: exerciseId,
    name: parsed.name,
    primary_muscle: parsed.primary_muscle,
    secondary_muscles: parsed.secondary_muscles,
    equipment: parsed.equipment,
    is_cardio: parsed.is_cardio,
    met: parsed.met,
    instructions: parsed.instructions?.trim() || null,
    created_by: userId,
    created_at: nowIso,
  };

  const queued = await executeOrEnqueueWorkoutMutation(
    {
      userId,
      kind: 'create_custom_exercise',
      payload: {
        exerciseId,
        name: exercise.name,
        primary_muscle: exercise.primary_muscle,
        secondary_muscles: exercise.secondary_muscles,
        equipment: exercise.equipment,
        is_cardio: exercise.is_cardio,
        met: exercise.met,
        instructions: exercise.instructions,
      },
    },
    async () => {
      const supabase = createClient();
      const { error } = await supabase.from('exercises').upsert(
        {
          id: exercise.id,
          name: exercise.name,
          primary_muscle: exercise.primary_muscle,
          secondary_muscles: exercise.secondary_muscles,
          equipment: exercise.equipment,
          is_cardio: exercise.is_cardio,
          met: exercise.met,
          instructions: exercise.instructions,
          created_by: userId,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(error.message);
    },
  );

  const snap = readWorkoutsSnapshot(userId);
  if (snap) {
    saveWorkoutsSnapshot(userId, {
      ...snap,
      exercises: [...snap.exercises, exercise].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    });
  }

  return { exercise, queued };
}

export async function upsertWorkoutTemplateWithOffline(
  userId: string,
  rawInput: WorkoutTemplateFormInput,
  exerciseById: ReadonlyMap<string, Exercise>,
): Promise<{ template: WorkoutTemplateWithExercises; queued: boolean }> {
  const parsed = workoutTemplateFormSchema.parse(rawInput);
  const templateId = parsed.id ?? generateUuid();
  const nowIso = new Date().toISOString();

  const normalizedExercises = parsed.exercises.map((ex, idx) => ({
    id: ex.id ?? generateUuid(),
    exercise_id: ex.exercise_id,
    position: idx,
    target_sets: ex.target_sets,
    target_reps_min: ex.target_reps_min,
    target_reps_max: Math.max(ex.target_reps_min, ex.target_reps_max),
    rest_seconds: ex.rest_seconds,
  }));

  const template: WorkoutTemplateWithExercises = {
    id: templateId,
    user_id: userId,
    name: parsed.name,
    notes: parsed.notes?.trim() || null,
    created_at: nowIso,
    exercises: normalizedExercises
      .map((item) => {
        const ex = exerciseById.get(item.exercise_id);
        if (!ex) return null;
        return {
          ...item,
          template_id: templateId,
          exercise: ex,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null),
  };

  const queued = await executeOrEnqueueWorkoutMutation(
    {
      userId,
      kind: 'upsert_workout_template',
      payload: {
        templateId,
        name: template.name,
        notes: template.notes,
        exercises: normalizedExercises,
      },
    },
    async () => {
      const supabase = createClient();
      const { error: tplErr } = await supabase.from('workout_templates').upsert(
        {
          id: templateId,
          user_id: userId,
          name: template.name,
          notes: template.notes,
        },
        { onConflict: 'id' },
      );
      if (tplErr) throw new Error(tplErr.message);

      const { error: delErr } = await supabase
        .from('workout_template_exercises')
        .delete()
        .eq('template_id', templateId);
      if (delErr) throw new Error(delErr.message);

      const { error: insErr } = await supabase
        .from('workout_template_exercises')
        .insert(
          normalizedExercises.map((ex) => ({
            id: ex.id,
            template_id: templateId,
            exercise_id: ex.exercise_id,
            position: ex.position,
            target_sets: ex.target_sets,
            target_reps_min: ex.target_reps_min,
            target_reps_max: ex.target_reps_max,
            rest_seconds: ex.rest_seconds,
          })),
        );
      if (insErr) throw new Error(insErr.message);
    },
  );

  const snap = readWorkoutsSnapshot(userId);
  if (snap) {
    const exists = snap.templates.some((t) => t.id === templateId);
    const nextTemplates = exists
      ? snap.templates.map((t) => (t.id === templateId ? template : t))
      : [...snap.templates, template];
    saveWorkoutsSnapshot(userId, { ...snap, templates: nextTemplates });
  }

  return { template, queued };
}

export async function deleteWorkoutTemplateWithOffline(
  userId: string,
  templateId: string,
): Promise<{ queued: boolean }> {
  const queued = await executeOrEnqueueWorkoutMutation(
    {
      userId,
      kind: 'delete_workout_template',
      payload: { templateId },
    },
    async () => {
      const supabase = createClient();
      const { error } = await supabase
        .from('workout_templates')
        .delete()
        .eq('id', templateId)
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
  );

  const snap = readWorkoutsSnapshot(userId);
  if (snap) {
    saveWorkoutsSnapshot(userId, {
      ...snap,
      templates: snap.templates.filter((t) => t.id !== templateId),
    });
  }

  return { queued };
}

export async function saveWorkoutSessionWithOffline(
  userId: string,
  rawInput: SaveWorkoutSessionInput,
  exerciseById: ReadonlyMap<string, Exercise>,
): Promise<{ summary: WorkoutSessionSummary; queued: boolean }> {
  const parsed = saveWorkoutSessionSchema.parse(rawInput);

  const sessionRow: WorkoutSession = {
    id: parsed.id,
    user_id: userId,
    template_id: parsed.template_id,
    name: parsed.name,
    log_date: parsed.log_date,
    started_at: parsed.started_at,
    ended_at: parsed.ended_at,
    notes: parsed.notes,
    est_kcal_burned: parsed.est_kcal_burned,
    created_at: parsed.ended_at,
  };

  const setRows: WorkoutSet[] = parsed.sets.map((s) => ({
    ...s,
    session_id: parsed.id,
    user_id: userId,
    created_at: parsed.ended_at,
  }));

  const summary = buildWorkoutSessionSummaries(
    [sessionRow],
    setRows,
    exerciseById,
  )[0];

  if (!summary) {
    throw new Error('Failed to build workout session summary');
  }

  const queued = await executeOrEnqueueWorkoutMutation(
    {
      userId,
      kind: 'save_workout_session',
      payload: {
        sessionId: parsed.id,
        templateId: parsed.template_id,
        name: parsed.name,
        logDate: parsed.log_date,
        startedAt: parsed.started_at,
        endedAt: parsed.ended_at,
        notes: parsed.notes,
        estKcalBurned: parsed.est_kcal_burned,
        sets: parsed.sets,
      },
    },
    async () => {
      const supabase = createClient();
      const { error: sessErr } = await supabase.from('workout_sessions').upsert(
        {
          id: parsed.id,
          user_id: userId,
          template_id: parsed.template_id,
          name: parsed.name,
          log_date: parsed.log_date,
          started_at: parsed.started_at,
          ended_at: parsed.ended_at,
          notes: parsed.notes,
          est_kcal_burned: parsed.est_kcal_burned,
        },
        { onConflict: 'id' },
      );
      if (sessErr) throw new Error(sessErr.message);

      const { error: delSetsErr } = await supabase
        .from('workout_sets')
        .delete()
        .eq('session_id', parsed.id)
        .eq('user_id', userId);
      if (delSetsErr) throw new Error(delSetsErr.message);

      const { error: setsErr } = await supabase.from('workout_sets').upsert(
        parsed.sets.map((s) => ({
          id: s.id,
          session_id: parsed.id,
          user_id: userId,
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
        { onConflict: 'id' },
      );
      if (setsErr) throw new Error(setsErr.message);
    },
  );

  const snap = readWorkoutsSnapshot(userId);
  if (snap) {
    const nextSessions = [
      summary,
      ...snap.sessions.filter((s) => s.id !== summary.id),
    ];
    saveWorkoutsSnapshot(userId, {
      ...snap,
      sessions: nextSessions,
      previousByExerciseId: buildPreviousPerformanceMap(nextSessions),
    });
  }

  if (!queued) {
    void emitActivityEventClient(userId, {
      type: 'workout_done',
      visibilityKey: 'workouts',
      payload: {
        session_name: summary.name,
        total_sets: summary.totalSets,
        total_volume_kg: summary.totalVolumeKg,
        est_kcal_burned: summary.est_kcal_burned,
      },
    });
    if (summary.prCount > 0) {
      const prSet = summary.sets.find((s) => s.is_pr);
      if (prSet) {
        void emitActivityEventClient(userId, {
          type: 'pr',
          visibilityKey: 'workouts',
          payload: {
            exercise_name: exerciseById.get(prSet.exercise_id)?.name ?? 'lift',
            weight_kg: prSet.weight_kg,
            reps: prSet.reps,
          },
        });
      }
    }
  }

  return { summary, queued };
}

export async function deleteWorkoutSessionWithOffline(
  userId: string,
  sessionId: string,
): Promise<{ queued: boolean }> {
  const queued = await executeOrEnqueueWorkoutMutation(
    {
      userId,
      kind: 'delete_workout_session',
      payload: { sessionId },
    },
    async () => {
      const supabase = createClient();
      const { error } = await supabase
        .from('workout_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
    },
  );

  const snap = readWorkoutsSnapshot(userId);
  if (snap) {
    const nextSessions = snap.sessions.filter((s) => s.id !== sessionId);
    saveWorkoutsSnapshot(userId, {
      ...snap,
      sessions: nextSessions,
      previousByExerciseId: buildPreviousPerformanceMap(nextSessions),
    });
  }

  return { queued };
}

export function getOfflineSessionSummary(
  userId: string,
  sessionId: string,
): WorkoutSessionSummary | null {
  const snap = readWorkoutsSnapshot(userId);
  if (!snap) return null;
  return snap.sessions.find((s) => s.id === sessionId) ?? null;
}

export function getOfflineExerciseProgress(
  userId: string,
  exerciseId: string,
): ExerciseProgressData | null {
  const snap = readWorkoutsSnapshot(userId);
  if (!snap) return null;
  const exercise = snap.exercises.find((e) => e.id === exerciseId);
  if (!exercise) return null;
  return buildExerciseProgressData(exercise, snap.sessions);
}
