import type { PrKind } from '@/lib/nutrition';
import type {
  Exercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from '@/types';

export interface WorkoutTemplateExerciseItem extends WorkoutTemplateExercise {
  exercise: Exercise;
}

export interface WorkoutTemplateWithExercises extends WorkoutTemplate {
  exercises: WorkoutTemplateExerciseItem[];
}

export interface WorkoutSetWithExercise extends WorkoutSet {
  exercise?: Exercise | null;
}

export interface WorkoutSessionSummary extends WorkoutSession {
  sets: WorkoutSetWithExercise[];
  totalSets: number;
  workingSets: number;
  totalVolumeKg: number;
  prCount: number;
  durationSec: number;
  musclesWorked: string[];
}

export interface PreviousSetSummary {
  set_index: number;
  reps: number | null;
  weight_kg: number | null;
  duration_sec: number | null;
  distance_m: number | null;
  is_warmup: boolean;
}

export interface ExercisePreviousPerformance {
  exerciseId: string;
  lastSessionDate: string | null;
  lastSets: PreviousSetSummary[];
  bestWeightKg: number;
  bestEst1Rm: number;
  maxReps: number;
  priorWorkingSets: { weightKg: number; reps: number }[];
}

export interface WorkoutsOverviewData {
  exercises: Exercise[];
  templates: WorkoutTemplateWithExercises[];
  sessions: WorkoutSessionSummary[];
  previousByExerciseId: Record<string, ExercisePreviousPerformance>;
  bodyWeightKg: number | null;
  weeklyWorkoutGoal: number;
}

export interface ActiveSetRowDraft {
  id: string;
  set_index: number;
  reps: string;
  weight: string; // displayed in user unit (kg or lb)
  durationMin: string;
  distanceKm: string;
  rpe: string;
  is_warmup: boolean;
  completed: boolean;
  is_pr: boolean;
  pr_kinds: PrKind[];
  est_1rm: number | null;
}

export interface ActiveExerciseDraft {
  exercise: Exercise;
  position: number;
  restSeconds: number;
  sets: ActiveSetRowDraft[];
}

export interface ActiveWorkoutDraft {
  sessionId: string;
  templateId: string | null;
  name: string;
  logDate: string;
  startedAt: string;
  elapsedSec: number;
  lastResumedAt: number | null; // epoch ms when timer is running, null when paused
  isPaused: boolean;
  exercises: ActiveExerciseDraft[];
  notes: string;
}

export interface ExerciseProgressSessionEntry {
  sessionId: string;
  sessionName: string;
  logDate: string;
  sets: {
    reps: number | null;
    weight_kg: number | null;
    duration_sec: number | null;
    distance_m: number | null;
    is_warmup: boolean;
    is_pr: boolean;
    est_1rm: number | null;
  }[];
  topEst1Rm: number;
  topWeightKg: number;
}

export interface ExerciseProgressData {
  exercise: Exercise;
  personalRecords: {
    heaviestWeightKg: number;
    bestEst1Rm: number;
    mostReps: number;
  };
  sessions: ExerciseProgressSessionEntry[];
}
