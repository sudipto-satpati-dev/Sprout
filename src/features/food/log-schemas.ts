import { z } from 'zod';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const ITEM_SOURCES = ['db', 'ai', 'manual'] as const;

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.');

export const resolveFoodRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Describe at least one food item.')
    .max(500, 'Please keep meal descriptions under 500 characters.'),
  meal_type: z.enum(MEAL_TYPES).optional(),
  date: isoDateSchema.optional(),
});

export const mealLogItemInputSchema = z.object({
  id: z.string().uuid(),
  food_id: z.string().uuid().nullable(),
  name: z.string().trim().min(1, 'Food name is required.').max(140),
  quantity: z.number().positive('Quantity must be greater than 0.').max(10000),
  unit: z.string().trim().min(1).max(32),
  grams: z.number().min(0).max(50000),
  kcal: z.number().min(0).max(20000),
  protein_g: z.number().min(0).max(2000),
  carbs_g: z.number().min(0).max(2000),
  fat_g: z.number().min(0).max(2000),
  fiber_g: z.number().min(0).max(2000),
  source: z.enum(ITEM_SOURCES),
  match_confidence: z.number().min(0).max(1).nullable(),
});

export const saveMealLogSchema = z.object({
  mealLogId: z.string().uuid(),
  logDate: isoDateSchema,
  meal: z.enum(MEAL_TYPES),
  isHomeCooked: z.boolean(),
  recipeId: z.string().uuid().nullable().optional(),
  items: z.array(mealLogItemInputSchema).min(1, 'Add at least one food item to save.'),
});

export const updateMealLogItemSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.number().positive('Quantity must be greater than 0.').max(10000),
  unit: z.string().trim().min(1).max(32),
  grams: z.number().min(0).max(50000),
  kcal: z.number().min(0).max(20000),
  protein_g: z.number().min(0).max(2000),
  carbs_g: z.number().min(0).max(2000),
  fat_g: z.number().min(0).max(2000),
  fiber_g: z.number().min(0).max(2000),
});

export const waterLogSchema = z.object({
  id: z.string().uuid(),
  logDate: isoDateSchema,
  amountMl: z
    .number()
    .int('Water amount must be a whole number of ml.')
    .min(1, 'Water amount must be at least 1 ml.')
    .max(3000, 'Single water log cannot exceed 3,000 ml.'),
});

export const weightLogSchema = z.object({
  id: z.string().uuid(),
  logDate: isoDateSchema,
  weightKg: z
    .number()
    .min(20, 'Weight must be at least 20 kg.')
    .max(500, 'Weight must be 500 kg or less.'),
  note: z.string().trim().max(240, 'Note must be 240 characters or less.').nullable(),
});

export type ResolveFoodRequest = z.infer<typeof resolveFoodRequestSchema>;
export type SaveMealLogInput = z.infer<typeof saveMealLogSchema>;
export type UpdateMealLogItemInput = z.infer<typeof updateMealLogItemSchema>;
export type WaterLogInput = z.infer<typeof waterLogSchema>;
export type WeightLogInput = z.infer<typeof weightLogSchema>;
