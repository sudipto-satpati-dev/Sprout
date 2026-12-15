import 'server-only';

import {
  buildExerciseProgressData,
  buildPreviousPerformanceMap,
  buildTemplatesWithExercises,
  buildWorkoutSessionSummaries,
  normalizeExerciseRow,
  resolveWeeklyWorkoutGoal,
} from '@/features/workouts/normalizers';
import type {
  ExerciseProgressData,
  WorkoutSessionSummary,
  WorkoutsOverviewData,
} from '@/features/workouts/types';
import { getMonthRangeStart, shiftIsoDate } from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/server';
import type {
  Exercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '@/types';

const WORKOUT_HISTORY_LOOKBACK_DAYS = 365;

export async function getWorkoutsOverviewServer(
  userId: string,
  todayIso: string,
  fallbackBodyWeightKg: number | null = null,
): Promise<WorkoutsOverviewData> {
  const supabase = await createClient();
  const sinceIso = shiftIsoDate(todayIso, -WORKOUT_HISTORY_LOOKBACK_DAYS);

  const [exercisesRes, templatesRes, sessionsRes, latestWeightRes] = await Promise.all([
    supabase
      .from('exercises')
      .select('*')
      .order('name', { ascending: true }),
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

  const exercises: Exercise[] = (exercisesRes.data ?? []).map((row) =>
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
      : Promise.resolve({ data: [] as WorkoutTemplateExercise[] }),
    sessionIds.length > 0
      ? supabase
          .from('workout_sets')
          .select('*')
          .eq('user_id', userId)
          .in('session_id', sessionIds)
          .order('exercise_position', { ascending: true })
          .order('set_index', { ascending: true })
      : Promise.resolve({ data: [] as WorkoutSet[] }),
  ]);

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

  const previousByExerciseId = buildPreviousPerformanceMap(sessionSummaries);

  const bodyWeightKg =
    latestWeightRes.data?.weight_kg !== undefined &&
    latestWeightRes.data?.weight_kg !== null
      ? Number(latestWeightRes.data.weight_kg)
      : fallbackBodyWeightKg;

  return {
    exercises,
    templates: templatesWithExercises,
    sessions: sessionSummaries,
    previousByExerciseId,
    bodyWeightKg,
    weeklyWorkoutGoal: resolveWeeklyWorkoutGoal(null),
  };
}

export async function getWorkoutSessionDetailServer(
  userId: string,
  sessionId: string,
): Promise<WorkoutSessionSummary | null> {
  const supabase = await createClient();

  const [sessionRes, setsRes, exercisesRes] = await Promise.all([
    supabase
      .from('workout_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('workout_sets')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .order('exercise_position', { ascending: true })
      .order('set_index', { ascending: true }),
    supabase.from('exercises').select('*'),
  ]);

  if (!sessionRes.data) return null;

  const exercises = (exercisesRes.data ?? []).map((row) =>
    normalizeExerciseRow(row as Exercise),
  );
  const exerciseById = new Map<string, Exercise>(exercises.map((e) => [e.id, e]));

  const summaries = buildWorkoutSessionSummaries(
    [sessionRes.data as WorkoutSession],
    (setsRes.data ?? []) as WorkoutSet[],
    exerciseById,
  );

  return summaries[0] ?? null;
}

export async function getExerciseProgressServer(
  userId: string,
  exerciseId: string,
): Promise<ExerciseProgressData | null> {
  const supabase = await createClient();

  const [exerciseRes, setsRes] = await Promise.all([
    supabase.from('exercises').select('*').eq('id', exerciseId).maybeSingle(),
    supabase
      .from('workout_sets')
      .select('*')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
      .order('created_at', { ascending: false }),
  ]);

  if (!exerciseRes.data) return null;

  const exercise = normalizeExerciseRow(exerciseRes.data as Exercise);
  const sets = (setsRes.data ?? []) as WorkoutSet[];
  const sessionIds = Array.from(new Set(sets.map((s) => s.session_id)));

  const sessionsRes =
    sessionIds.length > 0
      ? await supabase
          .from('workout_sessions')
          .select('*')
          .eq('user_id', userId)
          .in('id', sessionIds)
          .order('log_date', { ascending: false })
      : { data: [] as WorkoutSession[] };

  const exerciseById = new Map<string, Exercise>([[exercise.id, exercise]]);
  const summaries = buildWorkoutSessionSummaries(
    (sessionsRes.data ?? []) as WorkoutSession[],
    sets,
    exerciseById,
  );

  return buildExerciseProgressData(exercise, summaries);
}

export async function getWorkoutsCountThisMonthServer(
  userId: string,
  todayIso: string,
): Promise<number> {
  const supabase = await createClient();
  const monthStart = getMonthRangeStart(todayIso);

  const { count } = await supabase
    .from('workout_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('log_date', monthStart)
    .lte('log_date', todayIso);

  return count ?? 0;
}
