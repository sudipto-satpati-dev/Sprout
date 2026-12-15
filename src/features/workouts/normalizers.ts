import type {
  ExercisePreviousPerformance,
  ExerciseProgressData,
  ExerciseProgressSessionEntry,
  WorkoutSessionSummary,
  WorkoutSetWithExercise,
  WorkoutTemplateExerciseItem,
  WorkoutTemplateWithExercises,
} from '@/features/workouts/types';
import {
  computeSessionVolumeKg,
  DEFAULT_WEEKLY_WORKOUT_GOAL,
  estimate1RM,
} from '@/lib/nutrition';
import type {
  Exercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '@/types';

export function normalizeExerciseRow(row: Exercise): Exercise {
  return {
    ...row,
    met: row.met !== null ? Number(row.met) : null,
    secondary_muscles: Array.isArray(row.secondary_muscles) ? row.secondary_muscles : [],
  };
}

export function normalizeWorkoutSetRow(row: WorkoutSet): WorkoutSet {
  return {
    ...row,
    weight_kg: row.weight_kg !== null ? Number(row.weight_kg) : null,
    rpe: row.rpe !== null ? Number(row.rpe) : null,
    est_1rm: row.est_1rm !== null ? Number(row.est_1rm) : null,
  };
}

export function buildTemplatesWithExercises(
  templates: ReadonlyArray<WorkoutTemplate>,
  templateExercises: ReadonlyArray<WorkoutTemplateExercise>,
  exerciseById: ReadonlyMap<string, Exercise>,
): WorkoutTemplateWithExercises[] {
  const byTemplateId = new Map<string, WorkoutTemplateExerciseItem[]>();

  for (const item of templateExercises) {
    const exercise = exerciseById.get(item.exercise_id);
    if (!exercise) continue;
    const list = byTemplateId.get(item.template_id) ?? [];
    list.push({ ...item, exercise });
    byTemplateId.set(item.template_id, list);
  }

  return templates.map((tpl) => {
    const items = [...(byTemplateId.get(tpl.id) ?? [])].sort(
      (a, b) => a.position - b.position,
    );
    return {
      ...tpl,
      exercises: items,
    };
  });
}

export function buildWorkoutSessionSummaries(
  sessions: ReadonlyArray<WorkoutSession>,
  sets: ReadonlyArray<WorkoutSet>,
  exerciseById: ReadonlyMap<string, Exercise>,
): WorkoutSessionSummary[] {
  const setsBySession = new Map<string, WorkoutSetWithExercise[]>();

  for (const rawSet of sets) {
    const normalized = normalizeWorkoutSetRow(rawSet);
    const ex = exerciseById.get(normalized.exercise_id) ?? null;
    const list = setsBySession.get(normalized.session_id) ?? [];
    list.push({ ...normalized, exercise: ex });
    setsBySession.set(normalized.session_id, list);
  }

  return sessions.map((session) => {
    const sessionSets = [...(setsBySession.get(session.id) ?? [])].sort((a, b) => {
      if (a.exercise_position !== b.exercise_position) {
        return a.exercise_position - b.exercise_position;
      }
      return a.set_index - b.set_index;
    });

    const workingSets = sessionSets.filter((s) => !s.is_warmup).length;
    const prCount = sessionSets.filter((s) => s.is_pr && !s.is_warmup).length;
    const totalVolumeKg = computeSessionVolumeKg(sessionSets);

    const startMs = Date.parse(session.started_at);
    const endMs = session.ended_at ? Date.parse(session.ended_at) : startMs;
    const durationSec =
      Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
        ? Math.round((endMs - startMs) / 1000)
        : 0;

    const muscleSet = new Set<string>();
    for (const s of sessionSets) {
      if (s.exercise?.primary_muscle) {
        muscleSet.add(s.exercise.primary_muscle);
      }
    }

    return {
      ...session,
      est_kcal_burned:
        session.est_kcal_burned !== null ? Number(session.est_kcal_burned) : null,
      sets: sessionSets,
      totalSets: sessionSets.length,
      workingSets,
      totalVolumeKg,
      prCount,
      durationSec,
      musclesWorked: Array.from(muscleSet),
    };
  });
}

export function buildPreviousPerformanceMap(
  sessions: ReadonlyArray<WorkoutSessionSummary>,
): Record<string, ExercisePreviousPerformance> {
  // Sessions are ordered most-recent first (log_date desc, started_at desc)
  const sortedSessions = [...sessions].sort((a, b) => {
    if (a.log_date !== b.log_date) return b.log_date.localeCompare(a.log_date);
    return b.started_at.localeCompare(a.started_at);
  });

  const result: Record<string, ExercisePreviousPerformance> = {};

  for (const session of sortedSessions) {
    const groupedInSession = new Map<string, WorkoutSetWithExercise[]>();
    for (const s of session.sets) {
      const arr = groupedInSession.get(s.exercise_id) ?? [];
      arr.push(s);
      groupedInSession.set(s.exercise_id, arr);
    }

    for (const [exerciseId, exSets] of groupedInSession.entries()) {
      let entry = result[exerciseId];
      if (!entry) {
        entry = {
          exerciseId,
          lastSessionDate: session.log_date,
          lastSets: exSets.map((s) => ({
            set_index: s.set_index,
            reps: s.reps,
            weight_kg: s.weight_kg,
            duration_sec: s.duration_sec,
            distance_m: s.distance_m,
            is_warmup: s.is_warmup,
          })),
          bestWeightKg: 0,
          bestEst1Rm: 0,
          maxReps: 0,
          priorWorkingSets: [],
        };
        result[exerciseId] = entry;
      }

      for (const s of exSets) {
        if (s.is_warmup || !s.reps || s.reps <= 0) continue;
        const w = s.weight_kg ?? 0;
        entry.priorWorkingSets.push({ weightKg: w, reps: s.reps });
        if (w > entry.bestWeightKg) entry.bestWeightKg = w;
        if (s.reps > entry.maxReps) entry.maxReps = s.reps;
        const e1rm =
          s.est_1rm !== null && s.est_1rm > 0 ? s.est_1rm : estimate1RM(w, s.reps);
        if (e1rm > entry.bestEst1Rm) entry.bestEst1Rm = e1rm;
      }
    }
  }

  return result;
}

export function buildExerciseProgressData(
  exercise: Exercise,
  sessions: ReadonlyArray<WorkoutSessionSummary>,
): ExerciseProgressData {
  let heaviestWeightKg = 0;
  let bestEst1Rm = 0;
  let mostReps = 0;
  const entries: ExerciseProgressSessionEntry[] = [];

  const sorted = [...sessions].sort((a, b) => {
    if (a.log_date !== b.log_date) return b.log_date.localeCompare(a.log_date);
    return b.started_at.localeCompare(a.started_at);
  });

  for (const sess of sorted) {
    const exSets = sess.sets.filter((s) => s.exercise_id === exercise.id);
    if (exSets.length === 0) continue;

    let topEst1Rm = 0;
    let topWeightKg = 0;

    for (const s of exSets) {
      if (s.is_warmup) continue;
      const w = s.weight_kg ?? 0;
      const r = s.reps ?? 0;
      const e1rm =
        s.est_1rm !== null && s.est_1rm > 0 ? s.est_1rm : estimate1RM(w, r);

      if (w > heaviestWeightKg) heaviestWeightKg = w;
      if (r > mostReps) mostReps = r;
      if (e1rm > bestEst1Rm) bestEst1Rm = e1rm;
      if (e1rm > topEst1Rm) topEst1Rm = e1rm;
      if (w > topWeightKg) topWeightKg = w;
    }

    entries.push({
      sessionId: sess.id,
      sessionName: sess.name,
      logDate: sess.log_date,
      sets: exSets.map((s) => ({
        reps: s.reps,
        weight_kg: s.weight_kg,
        duration_sec: s.duration_sec,
        distance_m: s.distance_m,
        is_warmup: s.is_warmup,
        is_pr: s.is_pr,
        est_1rm: s.est_1rm,
      })),
      topEst1Rm,
      topWeightKg,
    });
  }

  return {
    exercise,
    personalRecords: {
      heaviestWeightKg,
      bestEst1Rm,
      mostReps,
    },
    sessions: entries,
  };
}

export function computeNextSuggestedTemplate(
  templates: ReadonlyArray<WorkoutTemplateWithExercises>,
  sessions: ReadonlyArray<WorkoutSessionSummary>,
): WorkoutTemplateWithExercises | null {
  if (templates.length === 0) return null;
  const lastTemplateId = sessions.find((s) => s.template_id !== null)?.template_id;
  if (!lastTemplateId) return templates[0] ?? null;

  const idx = templates.findIndex((t) => t.id === lastTemplateId);
  if (idx === -1) return templates[0] ?? null;
  return templates[(idx + 1) % templates.length] ?? templates[0] ?? null;
}

export function resolveWeeklyWorkoutGoal(goalFromProfile?: number | null): number {
  if (goalFromProfile && goalFromProfile >= 1 && goalFromProfile <= 7) {
    return goalFromProfile;
  }
  return DEFAULT_WEEKLY_WORKOUT_GOAL;
}
