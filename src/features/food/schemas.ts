import { z } from 'zod';
import { computePer100gFromServing, MAX_FOOD_KCAL_PER_100G } from '@/lib/nutrition';

export const SERVING_UNITS = [
  'g',
  'ml',
  'piece',
  'slice',
  'bowl',
  'cup',
  'tbsp',
  'tsp',
  'serving',
] as const;

export type ServingUnitOption = (typeof SERVING_UNITS)[number];

export const foodSearchQuerySchema = z.object({
  q: z.string().trim().max(100),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const baseFoodFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Food name must be at least 2 characters.')
    .max(100, 'Food name must be 100 characters or less.'),
  brand: z
    .string()
    .trim()
    .max(60, 'Brand must be 60 characters or less.')
    .optional()
    .default(''),
  cuisine: z
    .string()
    .trim()
    .max(40, 'Category/cuisine must be 40 characters or less.')
    .optional()
    .default(''),
  servingAmount: z
    .number()
    .positive('Serving size must be greater than 0.')
    .max(5000, 'Serving size is too large.'),
  servingUnit: z.enum(SERVING_UNITS),
  gramsPerUnit: z
    .number()
    .positive('Unit weight in grams must be greater than 0.')
    .max(5000, 'Unit weight is too large.'),
  kcal: z
    .number()
    .min(0, 'Calories cannot be negative.')
    .max(9500, 'Calories per serving is too high.'),
  proteinG: z.number().min(0, 'Protein cannot be negative.').max(1000),
  carbsG: z.number().min(0, 'Carbs cannot be negative.').max(1000),
  fatG: z.number().min(0, 'Fat cannot be negative.').max(1000),
  fiberG: z.number().min(0, 'Fiber cannot be negative.').max(1000),
  aliasesRaw: z.string().trim().max(250).optional().default(''),
});

function validateServingCalorieDensity(
  val: z.infer<typeof baseFoodFieldsSchema>,
  ctx: z.RefinementCtx,
) {
  const totalGrams =
    val.servingUnit === 'g' || val.servingUnit === 'ml'
      ? val.servingAmount
      : val.servingAmount * val.gramsPerUnit;

  if (!Number.isFinite(totalGrams) || totalGrams <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['servingAmount'],
      message: 'Total serving weight must be greater than 0 g.',
    });
    return;
  }

  const per100 = computePer100gFromServing({
    servingGrams: totalGrams,
    kcal: val.kcal,
    proteinG: val.proteinG,
    carbsG: val.carbsG,
    fatG: val.fatG,
    fiberG: val.fiberG,
  });

  if (per100.kcal_100 > MAX_FOOD_KCAL_PER_100G) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['kcal'],
      message: `Calories per 100 g (${per100.kcal_100} kcal) cannot exceed ${MAX_FOOD_KCAL_PER_100G} kcal.`,
    });
  }
}

export const updateOwnedFoodSchema = baseFoodFieldsSchema.superRefine(
  validateServingCalorieDensity,
);

export const createCustomFoodSchema = baseFoodFieldsSchema
  .extend({
    shareWithCommunity: z.boolean().default(false),
  })
  .superRefine(validateServingCalorieDensity);

export const foodReportSchema = z.object({
  foodId: z.string().uuid('Invalid food ID.'),
  reason: z
    .string()
    .trim()
    .min(5, 'Please describe what looks off (at least 5 characters).')
    .max(500, 'Report note must be 500 characters or less.'),
});

export type UpdateOwnedFoodValues = z.infer<typeof updateOwnedFoodSchema>;
export type CreateCustomFoodValues = z.infer<typeof createCustomFoodSchema>;
export type FoodReportValues = z.infer<typeof foodReportSchema>;
