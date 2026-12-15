import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  customExerciseSchema,
  saveWorkoutSessionSchema,
  workoutTemplateFormSchema,
} from '@/features/workouts/schemas';
import { resolveStarterTemplates } from '@/features/workouts/starter-templates';
import type { Exercise } from '@/types';

describe('workout Zod schemas', () => {
  it('validates custom exercise payloads', () => {
    const valid = customExerciseSchema.safeParse({
      name: 'Incline Cable Fly',
      primary_muscle: 'chest',
      equipment: 'cable',
      is_cardio: false,
      met: 4.5,
    });
    expect(valid.success).toBe(true);

    const invalid = customExerciseSchema.safeParse({
      name: '   ',
      primary_muscle: 'chest',
    });
    expect(invalid.success).toBe(false);
  });

  it('requires at least one exercise on workout templates', () => {
    const emptyTpl = workoutTemplateFormSchema.safeParse({
      name: 'Push Day',
      exercises: [],
    });
    expect(emptyTpl.success).toBe(false);

    const validTpl = workoutTemplateFormSchema.safeParse({
      name: 'Push Day',
      exercises: [
        {
          exercise_id: '00000000-0000-4000-8000-000000000001',
          position: 0,
          target_sets: 3,
          target_reps_min: 8,
          target_reps_max: 12,
          rest_seconds: 90,
        },
      ],
    });
    expect(validTpl.success).toBe(true);
  });

  it('requires at least one set when saving a workout session', () => {
    const res = saveWorkoutSessionSchema.safeParse({
      id: '00000000-0000-4000-8000-000000000002',
      template_id: null,
      name: 'Empty',
      log_date: '2026-12-16',
      started_at: '2026-12-16T08:00:00.000Z',
      ended_at: '2026-12-16T08:45:00.000Z',
      notes: null,
      est_kcal_burned: 250,
      sets: [],
    });
    expect(res.success).toBe(false);
  });
});

describe('starter workout templates against exercises.json', () => {
  it('resolves all exercises for Push, Pull, Legs, and Full Body', () => {
    const raw = JSON.parse(
      readFileSync(resolve(process.cwd(), 'supabase/seed/exercises.json'), 'utf8'),
    ) as Array<{
      name: string;
      primary_muscle: string;
      secondary_muscles: string[];
      equipment: string;
      is_cardio: boolean;
      met: number;
      instructions: string;
    }>;

    const fakeExercises: Exercise[] = raw.map((item, idx) => ({
      id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      name: item.name,
      primary_muscle: item.primary_muscle,
      secondary_muscles: item.secondary_muscles,
      equipment: item.equipment,
      is_cardio: item.is_cardio,
      met: item.met,
      instructions: item.instructions,
      created_by: null,
      created_at: '2026-12-16T00:00:00.000Z',
    }));

    const resolved = resolveStarterTemplates(fakeExercises);
    expect(resolved).toHaveLength(4);
    expect(resolved.map((t) => t.name)).toEqual([
      'Push Day',
      'Pull Day',
      'Legs & Core',
      'Full Body',
    ]);
    for (const tpl of resolved) {
      expect(tpl.exercises.length).toBeGreaterThanOrEqual(6);
    }
  });
});
