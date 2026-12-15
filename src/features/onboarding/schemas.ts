import { z } from 'zod';
import { isAdult } from '@/lib/nutrition';

export const sexSchema = z.enum(['male', 'female', 'other']);
export const goalSchema = z.enum(['lose', 'maintain', 'gain']);
export const activitySchema = z.enum([
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
]);
export const dietSchema = z.enum([
  'omnivore',
  'vegetarian',
  'eggetarian',
  'vegan',
  'pescatarian',
  'keto',
  'other',
]);
export const unitSystemSchema = z.enum(['metric', 'imperial']);

export const onboardingSubmitSchema = z.object({
  sex: sexSchema,
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid birth date.')
    .refine((value) => {
      try {
        return isAdult(value);
      } catch {
        return false;
      }
    }, 'Sprout is designed for adults 18 and older.'),
  heightCm: z
    .number()
    .min(90, 'Height must be at least 90 cm.')
    .max(250, 'Height must be 250 cm or less.'),
  startWeightKg: z
    .number()
    .min(25, 'Weight must be at least 25 kg.')
    .max(400, 'Weight must be 400 kg or less.'),
  goal: goalSchema,
  targetWeightKg: z
    .number()
    .min(25, 'Target weight must be at least 25 kg.')
    .max(400, 'Target weight must be 400 kg or less.'),
  weeklyPaceKg: z.number().min(0).max(2),
  activityLevel: activitySchema,
  diet: dietSchema,
  allergies: z.array(z.string().trim().min(1).max(40)).max(25),
  cuisines: z.array(z.string().trim().min(1).max(40)).max(20),
  unitSystem: unitSystemSchema,
  calorieTarget: z.number().int().min(600).max(10000),
  proteinTargetG: z.number().int().min(10).max(600),
  carbTargetG: z.number().int().min(0).max(1500),
  fatTargetG: z.number().int().min(10).max(400),
  waterTargetMl: z.number().int().min(250).max(10000),
  timezone: z.string().trim().min(1).max(100),
});

export type OnboardingSubmitValues = z.infer<typeof onboardingSubmitSchema>;

export interface OnboardingDraft {
  step: 1 | 2 | 3 | 4 | 5;
  sex: 'male' | 'female' | 'other';
  birthDate: string;
  heightCm: number;
  startWeightKg: number;
  heightUnit: 'cm' | 'ft';
  weightUnit: 'kg' | 'lb';
  unitSystem: 'metric' | 'imperial';
  goal: 'lose' | 'maintain' | 'gain';
  targetWeightKg: number;
  weeklyPaceKg: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  plannedGymDays: number;
  diet:
    'omnivore' | 'vegetarian' | 'eggetarian' | 'vegan' | 'pescatarian' | 'keto' | 'other';
  allergies: string[];
  cuisines: string[];
  customOverrides: {
    calorieTarget?: number;
    proteinTargetG?: number;
    carbTargetG?: number;
    fatTargetG?: number;
    waterTargetMl?: number;
  };
}

export const DEFAULT_ONBOARDING_DRAFT: OnboardingDraft = {
  step: 1,
  sex: 'female',
  birthDate: '1995-05-14',
  heightCm: 168,
  startWeightKg: 68,
  heightUnit: 'cm',
  weightUnit: 'kg',
  unitSystem: 'metric',
  goal: 'lose',
  targetWeightKg: 62,
  weeklyPaceKg: 0.5,
  activityLevel: 'moderate',
  plannedGymDays: 3,
  diet: 'omnivore',
  allergies: [],
  cuisines: [],
  customOverrides: {},
};
