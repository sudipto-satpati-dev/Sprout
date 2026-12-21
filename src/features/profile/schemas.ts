import { z } from 'zod';
import {
  activitySchema,
  dietSchema,
  goalSchema,
  unitSystemSchema,
} from '@/features/onboarding/schemas';
import { usernameSchema } from '@/lib/nutrition';

export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .max(60, 'Display name must be 60 characters or less.')
    .optional(),
  username: usernameSchema,
  diet: dietSchema,
  timezone: z.string().trim().min(1).max(100),
  avatarUrl: z
    .string()
    .trim()
    .url('Invalid avatar URL.')
    .max(2048)
    .refine((value) => /^https?:\/\//i.test(value), 'Avatar URL must use HTTP or HTTPS.')
    .nullable()
    .optional(),
});

export const goalsUpdateSchema = z.object({
  goal: goalSchema,
  startWeightKg: z
    .number()
    .min(25, 'Weight must be at least 25 kg.')
    .max(400, 'Weight must be 400 kg or less.'),
  targetWeightKg: z
    .number()
    .min(25, 'Target weight must be at least 25 kg.')
    .max(400, 'Target weight must be 400 kg or less.'),
  weeklyPaceKg: z.number().min(0).max(2),
  activityLevel: activitySchema,
  calorieTarget: z.number().int().min(600).max(10000),
  proteinTargetG: z.number().int().min(10).max(600),
  carbTargetG: z.number().int().min(0).max(1500),
  fatTargetG: z.number().int().min(10).max(400),
  waterTargetMl: z.number().int().min(250).max(10000),
  hideCalories: z.boolean(),
});

export const preferencesUpdateSchema = z.object({
  unitSystem: unitSystemSchema,
  theme: z.enum(['light', 'dark', 'system']),
  timezone: z.string().trim().min(1).max(100),
});

export type ProfileUpdateValues = z.infer<typeof profileUpdateSchema>;
export type GoalsUpdateValues = z.infer<typeof goalsUpdateSchema>;
export type PreferencesUpdateValues = z.infer<typeof preferencesUpdateSchema>;
