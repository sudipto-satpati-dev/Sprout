import type { Exercise } from '@/types';

export interface StarterTemplateSeed {
  key: 'push' | 'pull' | 'legs' | 'full_body';
  name: string;
  notes: string;
  exercises: {
    name: string;
    target_sets: number;
    target_reps_min: number;
    target_reps_max: number;
    rest_seconds: number;
  }[];
}

export const STARTER_WORKOUT_TEMPLATES: StarterTemplateSeed[] = [
  {
    key: 'push',
    name: 'Push Day',
    notes: 'Chest, shoulders, and triceps strength & hypertrophy',
    exercises: [
      {
        name: 'Barbell Bench Press',
        target_sets: 3,
        target_reps_min: 6,
        target_reps_max: 8,
        rest_seconds: 120,
      },
      {
        name: 'Incline Dumbbell Press',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Seated Dumbbell Shoulder Press',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Dumbbell Lateral Raise',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 15,
        rest_seconds: 60,
      },
      {
        name: 'Tricep Rope Pushdown',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 14,
        rest_seconds: 60,
      },
      {
        name: 'Overhead Cable Tricep Extension',
        target_sets: 2,
        target_reps_min: 10,
        target_reps_max: 15,
        rest_seconds: 60,
      },
    ],
  },
  {
    key: 'pull',
    name: 'Pull Day',
    notes: 'Back width, thickness, rear delts, and biceps',
    exercises: [
      {
        name: 'Lat Pulldown',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Seated Cable Row',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Single-Arm Dumbbell Row',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Cable Face Pull',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 15,
        rest_seconds: 60,
      },
      {
        name: 'Dumbbell Bicep Curl',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 60,
      },
      {
        name: 'Hammer Curl',
        target_sets: 2,
        target_reps_min: 10,
        target_reps_max: 14,
        rest_seconds: 60,
      },
    ],
  },
  {
    key: 'legs',
    name: 'Legs & Core',
    notes: 'Quads, hamstrings, glutes, calves, and abs',
    exercises: [
      {
        name: 'Barbell Back Squat',
        target_sets: 3,
        target_reps_min: 6,
        target_reps_max: 8,
        rest_seconds: 120,
      },
      {
        name: 'Romanian Deadlift',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 10,
        rest_seconds: 120,
      },
      {
        name: 'Leg Press',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Seated Leg Curl',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 14,
        rest_seconds: 60,
      },
      {
        name: 'Standing Calf Raise',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 16,
        rest_seconds: 60,
      },
      {
        name: 'Hanging Knee Raise',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 15,
        rest_seconds: 60,
      },
    ],
  },
  {
    key: 'full_body',
    name: 'Full Body',
    notes: 'Balanced 3-day compound routine',
    exercises: [
      {
        name: 'Goblet Squat',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Dumbbell Bench Press',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Lat Pulldown',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Dumbbell Romanian Deadlift',
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      },
      {
        name: 'Overhead Barbell Press',
        target_sets: 3,
        target_reps_min: 6,
        target_reps_max: 10,
        rest_seconds: 90,
      },
      {
        name: 'Plank',
        target_sets: 3,
        target_reps_min: 30,
        target_reps_max: 60,
        rest_seconds: 60,
      },
    ],
  },
];

export function resolveStarterTemplates(exercises: ReadonlyArray<Exercise>) {
  const byName = new Map<string, Exercise>();
  for (const ex of exercises) {
    byName.set(ex.name.toLowerCase(), ex);
  }

  return STARTER_WORKOUT_TEMPLATES.map((tpl) => {
    const resolvedExercises = tpl.exercises
      .map((item, idx) => {
        const match = byName.get(item.name.toLowerCase());
        if (!match) return null;
        return {
          exercise_id: match.id,
          position: idx,
          target_sets: item.target_sets,
          target_reps_min: item.target_reps_min,
          target_reps_max: item.target_reps_max,
          rest_seconds: item.rest_seconds,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return {
      name: tpl.name,
      notes: tpl.notes,
      exercises: resolvedExercises,
    };
  }).filter((tpl) => tpl.exercises.length > 0);
}
