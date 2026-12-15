import { z } from 'zod';

export const customExerciseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter an exercise name')
    .max(120, 'Keep exercise name under 120 characters'),
  primary_muscle: z
    .enum([
      'chest',
      'back',
      'legs',
      'shoulders',
      'biceps',
      'triceps',
      'forearms',
      'core',
      'glutes',
      'calves',
      'cardio',
      'full_body',
    ])
    .default('chest'),
  secondary_muscles: z
    .array(z.string().trim().min(1).max(40))
    .max(6)
    .default([]),
  equipment: z
    .enum([
      'barbell',
      'dumbbell',
      'machine',
      'bodyweight',
      'cable',
      'band',
      'kettlebell',
      'cardio_machine',
      'other',
    ])
    .default('dumbbell'),
  is_cardio: z.boolean().default(false),
  met: z.number().min(1).max(25).nullable().default(5.0),
  instructions: z
    .string()
    .trim()
    .max(500, 'Keep instructions under 500 characters')
    .nullable()
    .optional(),
});

export type CustomExerciseInput = z.infer<typeof customExerciseSchema>;

export const templateExerciseItemSchema = z.object({
  id: z.string().uuid().optional(),
  exercise_id: z.string().uuid(),
  position: z.number().int().min(0),
  target_sets: z.number().int().min(1).max(30).default(3),
  target_reps_min: z.number().int().min(1).max(200).default(8),
  target_reps_max: z.number().int().min(1).max(200).default(12),
  rest_seconds: z.number().int().min(0).max(600).default(90),
});

export const workoutTemplateFormSchema = z.object({
  id: z.string().uuid().optional(),
  name: z
    .string()
    .trim()
    .min(1, 'Enter a template name')
    .max(100, 'Keep template name under 100 characters'),
  notes: z.string().trim().max(400).nullable().optional(),
  exercises: z
    .array(templateExerciseItemSchema)
    .min(1, 'Add at least one exercise to the template'),
});

export type WorkoutTemplateFormInput = z.infer<typeof workoutTemplateFormSchema>;

export const workoutSetPayloadSchema = z.object({
  id: z.string().uuid(),
  exercise_id: z.string().uuid(),
  exercise_position: z.number().int().min(0),
  set_index: z.number().int().min(0),
  reps: z.number().int().min(0).max(10000).nullable(),
  weight_kg: z.number().min(0).max(2000).nullable(),
  duration_sec: z.number().int().min(0).max(86400).nullable(),
  distance_m: z.number().int().min(0).max(500000).nullable(),
  rpe: z.number().min(1).max(10).nullable(),
  is_warmup: z.boolean(),
  is_pr: z.boolean(),
  est_1rm: z.number().min(0).nullable(),
});

export type WorkoutSetPayload = z.infer<typeof workoutSetPayloadSchema>;

export const saveWorkoutSessionSchema = z.object({
  id: z.string().uuid(),
  template_id: z.string().uuid().nullable(),
  name: z
    .string()
    .trim()
    .min(1, 'Enter a workout name')
    .max(100, 'Keep workout name under 100 characters'),
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  started_at: z.string().min(1),
  ended_at: z.string().min(1),
  notes: z.string().trim().max(500).nullable(),
  est_kcal_burned: z.number().int().min(0).max(10000).nullable(),
  sets: z.array(workoutSetPayloadSchema).min(1, 'Complete at least one set to finish'),
});

export type SaveWorkoutSessionInput = z.infer<typeof saveWorkoutSessionSchema>;
