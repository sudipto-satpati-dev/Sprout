import { z } from 'zod';

export const adminVerifyFoodSchema = z.object({
  action: z.literal('verify'),
  foodId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  cuisine: z.string().trim().max(80).nullable().optional().default(null),
  kcal_100: z.number().finite().min(0).max(950),
  protein_100: z.number().finite().min(0).max(100),
  carbs_100: z.number().finite().min(0).max(100),
  fat_100: z.number().finite().min(0).max(100),
  fiber_100: z.number().finite().min(0).max(100),
  default_serving_g: z.number().finite().positive().max(2000),
  default_serving_label: z.string().trim().min(1).max(80),
});

export const adminMergeFoodSchema = z.object({
  action: z.literal('merge'),
  sourceId: z.string().uuid(),
  targetId: z.string().uuid(),
});

export const adminRejectFoodSchema = z.object({
  action: z.literal('reject'),
  foodId: z.string().uuid(),
});

export const adminReviewRecipeSchema = z.object({
  action: z.literal('review_recipe'),
  recipeId: z.string().uuid(),
  decision: z.enum(['approve', 'reject']),
});

export const adminModerationActionSchema = z.discriminatedUnion('action', [
  adminVerifyFoodSchema,
  adminMergeFoodSchema,
  adminRejectFoodSchema,
  adminReviewRecipeSchema,
]);

export type AdminModerationAction = z.infer<typeof adminModerationActionSchema>;

export function computeAtwaterKcal(
  protein100: number,
  carbs100: number,
  fat100: number,
): number {
  return Math.round(protein100 * 4 + carbs100 * 4 + fat100 * 9);
}

export function checkMacroCalorieAlignment(params: {
  kcal100: number;
  protein100: number;
  carbs100: number;
  fat100: number;
}): {
  aligned: boolean;
  calculatedKcal: number;
  diffKcal: number;
} {
  const calculatedKcal = computeAtwaterKcal(
    params.protein100,
    params.carbs100,
    params.fat100,
  );
  const diffKcal = Math.abs(Math.round(params.kcal100) - calculatedKcal);
  const tolerance = Math.max(15, Math.round(calculatedKcal * 0.25));
  return {
    aligned: diffKcal <= tolerance,
    calculatedKcal,
    diffKcal,
  };
}
