import { shiftIsoDate } from './date';

export const DEFAULT_BODY_WEIGHT_KG = 70;
export const DEFAULT_STRENGTH_MET = 5.0;
export const DEFAULT_CARDIO_MET = 7.5;
export const DEFAULT_REST_SECONDS = 90;
export const DEFAULT_WEEKLY_WORKOUT_GOAL = 4;

export const MUSCLE_FILTER_CHIPS = [
  'All',
  'Chest',
  'Back',
  'Legs',
  'Shoulders',
  'Arms',
  'Core',
  'Cardio',
] as const;

export type MuscleFilterChip = (typeof MUSCLE_FILTER_CHIPS)[number];

export const EQUIPMENT_FILTER_CHIPS = [
  'All',
  'Barbell',
  'Dumbbell',
  'Bodyweight',
  'Cable',
  'Machine',
  'Kettlebell',
  'Band',
] as const;

export type EquipmentFilterChip = (typeof EQUIPMENT_FILTER_CHIPS)[number];

export const MUSCLE_GROUP_MAP: Record<Exclude<MuscleFilterChip, 'All'>, string[]> = {
  Chest: ['chest'],
  Back: ['back'],
  Legs: ['legs', 'glutes', 'calves'],
  Shoulders: ['shoulders'],
  Arms: ['biceps', 'triceps', 'forearms', 'arms'],
  Core: ['core'],
  Cardio: ['cardio', 'full_body'],
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Epley 1RM formula: weight * (1 + reps / 30) for reps > 1, or weight for reps === 1.
 */
export function estimate1RM(weightKg: number, reps: number): number {
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(reps) ||
    weightKg <= 0 ||
    reps <= 0
  ) {
    return 0;
  }
  if (reps === 1) {
    return round2(weightKg);
  }
  return round2(weightKg * (1 + reps / 30));
}

export function computeSetVolumeKg(
  weightKg: number | null | undefined,
  reps: number | null | undefined,
  isWarmup = false,
): number {
  if (isWarmup) return 0;
  if (
    weightKg === null ||
    weightKg === undefined ||
    reps === null ||
    reps === undefined ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(reps) ||
    weightKg <= 0 ||
    reps <= 0
  ) {
    return 0;
  }
  return round2(weightKg * reps);
}

export function computeSessionVolumeKg(
  sets: ReadonlyArray<{
    weight_kg?: number | null;
    reps?: number | null;
    is_warmup?: boolean;
  }>,
): number {
  let total = 0;
  for (const s of sets) {
    total += computeSetVolumeKg(s.weight_kg, s.reps, Boolean(s.is_warmup));
  }
  return Math.round(total);
}

export interface HistoricalSetLike {
  exercise_id: string;
  reps: number | null;
  weight_kg: number | null;
  is_warmup: boolean;
  est_1rm?: number | null;
}

export interface ExercisePrBaseline {
  hasPriorHistory: boolean;
  bestWeightKg: number;
  bestEst1Rm: number;
  maxReps: number;
  priorWorkingSets: { weightKg: number; reps: number }[];
}

export function buildExercisePrBaseline(
  priorSets: ReadonlyArray<HistoricalSetLike>,
): ExercisePrBaseline {
  let bestWeightKg = 0;
  let bestEst1Rm = 0;
  let maxReps = 0;
  const working: { weightKg: number; reps: number }[] = [];

  for (const s of priorSets) {
    if (s.is_warmup) continue;
    const reps = s.reps ?? 0;
    const weightKg = s.weight_kg ?? 0;
    if (reps <= 0) continue;

    working.push({ weightKg, reps });
    if (weightKg > bestWeightKg) bestWeightKg = weightKg;
    if (reps > maxReps) maxReps = reps;

    const e1rm =
      s.est_1rm !== null && s.est_1rm !== undefined && s.est_1rm > 0
        ? s.est_1rm
        : estimate1RM(weightKg, reps);
    if (e1rm > bestEst1Rm) bestEst1Rm = e1rm;
  }

  return {
    hasPriorHistory: working.length > 0,
    bestWeightKg,
    bestEst1Rm,
    maxReps,
    priorWorkingSets: working,
  };
}

export type PrKind = 'weight' | '1rm' | 'reps';

export interface SetPrEvaluation {
  isPr: boolean;
  kinds: PrKind[];
  est1Rm: number;
}

export function evaluateSetAgainstBaseline(
  input: {
    weightKg: number | null;
    reps: number | null;
    isWarmup: boolean;
  },
  baseline: ExercisePrBaseline,
): SetPrEvaluation {
  if (input.isWarmup || input.reps === null || input.reps <= 0) {
    return { isPr: false, kinds: [], est1Rm: 0 };
  }

  const weightKg = input.weightKg !== null && input.weightKg > 0 ? input.weightKg : 0;
  const reps = input.reps;
  const est1Rm = weightKg > 0 ? estimate1RM(weightKg, reps) : 0;

  if (!baseline.hasPriorHistory) {
    return { isPr: false, kinds: [], est1Rm };
  }

  const kinds: PrKind[] = [];

  if (weightKg > 0 && weightKg > baseline.bestWeightKg) {
    kinds.push('weight');
  }

  if (est1Rm > 0 && est1Rm > baseline.bestEst1Rm) {
    kinds.push('1rm');
  }

  if (weightKg > 0) {
    // Rep PR if we matched or exceeded a previously lifted weight with strictly more reps
    const matchingOrHeavier = baseline.priorWorkingSets.filter(
      (s) => s.weightKg >= weightKg,
    );
    if (matchingOrHeavier.length > 0) {
      const bestRepsAtOrAbove = Math.max(...matchingOrHeavier.map((s) => s.reps));
      if (reps > bestRepsAtOrAbove) {
        kinds.push('reps');
      }
    }
  } else if (reps > baseline.maxReps) {
    kinds.push('reps');
  }

  return {
    isPr: kinds.length > 0,
    kinds,
    est1Rm,
  };
}

export interface SessionSetInput {
  id: string;
  exercise_id: string;
  exercise_position: number;
  set_index: number;
  reps: number | null;
  weight_kg: number | null;
  duration_sec: number | null;
  distance_m: number | null;
  rpe: number | null;
  is_warmup: boolean;
}

export interface EvaluatedSessionSet extends SessionSetInput {
  is_pr: boolean;
  est_1rm: number | null;
  pr_kinds: PrKind[];
}

export interface ExercisePrSummary {
  exercise_id: string;
  set_id: string;
  weight_kg: number | null;
  reps: number | null;
  est_1rm: number;
  kinds: PrKind[];
}

export function evaluateSessionSets(
  sets: ReadonlyArray<SessionSetInput>,
  priorSetsByExercise: ReadonlyMap<string, ReadonlyArray<HistoricalSetLike>>,
): {
  evaluatedSets: EvaluatedSessionSet[];
  exercisePrs: ExercisePrSummary[];
} {
  const ordered = [...sets].sort((a, b) => {
    if (a.exercise_position !== b.exercise_position) {
      return a.exercise_position - b.exercise_position;
    }
    return a.set_index - b.set_index;
  });

  // Track running baselines per exercise so multiple sets in the same session progress properly
  const runningBaselines = new Map<string, ExercisePrBaseline>();
  const bestPrByExercise = new Map<string, ExercisePrSummary>();
  const evaluatedSets: EvaluatedSessionSet[] = [];

  for (const s of ordered) {
    let baseline = runningBaselines.get(s.exercise_id);
    if (!baseline) {
      baseline = buildExercisePrBaseline(priorSetsByExercise.get(s.exercise_id) ?? []);
      runningBaselines.set(s.exercise_id, baseline);
    }

    const result = evaluateSetAgainstBaseline(
      {
        weightKg: s.weight_kg,
        reps: s.reps,
        isWarmup: s.is_warmup,
      },
      baseline,
    );

    evaluatedSets.push({
      ...s,
      is_pr: result.isPr,
      est_1rm: result.est1Rm > 0 ? result.est1Rm : null,
      pr_kinds: result.kinds,
    });

    if (!s.is_warmup && s.reps !== null && s.reps > 0) {
      const weightKg = s.weight_kg ?? 0;
      if (baseline.hasPriorHistory) {
        if (weightKg > baseline.bestWeightKg) baseline.bestWeightKg = weightKg;
        if (result.est1Rm > baseline.bestEst1Rm) baseline.bestEst1Rm = result.est1Rm;
        if (s.reps > baseline.maxReps) baseline.maxReps = s.reps;
        baseline.priorWorkingSets.push({ weightKg, reps: s.reps });
      }
    }

    if (result.isPr) {
      const existing = bestPrByExercise.get(s.exercise_id);
      const mergedKinds = Array.from(
        new Set([...(existing?.kinds ?? []), ...result.kinds]),
      ) as PrKind[];

      const shouldReplace =
        !existing ||
        result.est1Rm > existing.est_1rm ||
        (result.est1Rm === existing.est_1rm &&
          (s.weight_kg ?? 0) > (existing.weight_kg ?? 0));

      if (shouldReplace) {
        bestPrByExercise.set(s.exercise_id, {
          exercise_id: s.exercise_id,
          set_id: s.id,
          weight_kg: s.weight_kg,
          reps: s.reps,
          est_1rm: result.est1Rm,
          kinds: mergedKinds,
        });
      } else if (existing) {
        existing.kinds = mergedKinds;
      }
    }
  }

  return {
    evaluatedSets,
    exercisePrs: Array.from(bestPrByExercise.values()),
  };
}

export interface ExerciseBurnInput {
  isCardio: boolean;
  met: number | null;
  explicitDurationSec: number;
  workingSetCount: number;
}

/**
 * Estimates workout calories burned using ACSM MET formula:
 * kcal = MET * bodyWeightKg * (durationSec / 3600).
 */
export function estimateWorkoutCaloriesBurned(input: {
  totalDurationSec: number;
  bodyWeightKg?: number | null;
  exercises: ReadonlyArray<ExerciseBurnInput>;
}): number {
  const weightKg =
    input.bodyWeightKg !== null &&
    input.bodyWeightKg !== undefined &&
    Number.isFinite(input.bodyWeightKg) &&
    input.bodyWeightKg > 0
      ? input.bodyWeightKg
      : DEFAULT_BODY_WEIGHT_KG;

  let explicitCardioSec = 0;
  let explicitKcal = 0;
  let totalRemainingWeighting = 0;

  const remainingExercises: { met: number; weight: number }[] = [];

  for (const ex of input.exercises) {
    const met =
      ex.met !== null && Number.isFinite(ex.met) && ex.met > 0
        ? ex.met
        : ex.isCardio
          ? DEFAULT_CARDIO_MET
          : DEFAULT_STRENGTH_MET;

    if (ex.explicitDurationSec > 0) {
      explicitCardioSec += ex.explicitDurationSec;
      explicitKcal += met * weightKg * (ex.explicitDurationSec / 3600);
    } else if (ex.workingSetCount > 0) {
      remainingExercises.push({ met, weight: ex.workingSetCount });
      totalRemainingWeighting += ex.workingSetCount;
    }
  }

  const remainingSec = Math.max(0, input.totalDurationSec - explicitCardioSec);
  let remainingKcal = 0;

  if (remainingSec > 0) {
    if (totalRemainingWeighting > 0) {
      for (const item of remainingExercises) {
        const shareSec = remainingSec * (item.weight / totalRemainingWeighting);
        remainingKcal += item.met * weightKg * (shareSec / 3600);
      }
    } else if (explicitCardioSec === 0) {
      // Fallback if session had duration but no set-weighted exercises
      remainingKcal = DEFAULT_STRENGTH_MET * weightKg * (remainingSec / 3600);
    }
  }

  return Math.max(0, Math.round(explicitKcal + remainingKcal));
}

export interface MuscleVolumeSummary {
  muscle: string;
  sets: number;
  volumeKg: number;
}

export function computeWeeklyMuscleVolume(
  sets: ReadonlyArray<{
    primary_muscle: string;
    weight_kg: number | null;
    reps: number | null;
    is_warmup: boolean;
  }>,
): MuscleVolumeSummary[] {
  const map = new Map<string, { sets: number; volumeKg: number }>();

  for (const s of sets) {
    if (s.is_warmup) continue;
    const muscle = s.primary_muscle.toLowerCase();
    const cur = map.get(muscle) ?? { sets: 0, volumeKg: 0 };
    cur.sets += 1;
    cur.volumeKg += computeSetVolumeKg(s.weight_kg, s.reps, false);
    map.set(muscle, cur);
  }

  return Array.from(map.entries())
    .map(([muscle, val]) => ({
      muscle,
      sets: val.sets,
      volumeKg: Math.round(val.volumeKg),
    }))
    .sort((a, b) => {
      if (b.sets !== a.sets) return b.sets - a.sets;
      return b.volumeKg - a.volumeKg;
    });
}

export function matchesMuscleFilter(
  primaryMuscle: string,
  filter: MuscleFilterChip,
): boolean {
  if (filter === 'All') return true;
  const allowed = MUSCLE_GROUP_MAP[filter];
  return allowed.includes(primaryMuscle.toLowerCase());
}

export function formatDurationCompact(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMuscleLabel(muscle: string): string {
  const normalized = muscle.trim().toLowerCase();
  if (normalized === 'full_body') return 'Full body';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function formatEquipmentLabel(equipment: string | null | undefined): string {
  if (!equipment) return 'Other';
  const normalized = equipment.trim().toLowerCase();
  if (normalized === 'cardio_machine') return 'Cardio machine';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function getMonthRangeStart(todayIso: string): string {
  return `${todayIso.slice(0, 7)}-01`;
}

export function getRangeStartIso(
  todayIso: string,
  range: '1M' | '3M' | '6M' | 'All',
): string | null {
  switch (range) {
    case '1M':
      return shiftIsoDate(todayIso, -30);
    case '3M':
      return shiftIsoDate(todayIso, -90);
    case '6M':
      return shiftIsoDate(todayIso, -180);
    case 'All':
      return null;
  }
}
