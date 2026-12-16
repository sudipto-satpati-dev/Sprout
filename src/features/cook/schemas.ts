import { z } from 'zod';
import { COOKING_CATEGORIES } from '@/lib/nutrition';
import { MEAL_TYPES, isoDateSchema } from '@/features/food/log-schemas';

export const pantryItemFormSchema = z.object({
  id: z.string().uuid().optional(),
  food_id: z.string().uuid().nullable().optional().default(null),
  name: z.string().trim().min(1, 'Ingredient name is required.').max(140),
  quantity: z
    .number()
    .finite()
    .min(0, 'Quantity cannot be negative.')
    .max(50000)
    .nullable(),
  unit: z.string().trim().min(1, 'Unit is required.').max(32),
  grams: z.number().finite().min(0).max(100000).nullable(),
  category: z.enum(COOKING_CATEGORIES).optional(),
  expires_on: isoDateSchema.nullable().optional().default(null),
  is_staple: z.boolean().default(false),
});

export const pantryQuickAddSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Enter one or more ingredients.')
    .max(500, 'Please keep quick-add under 500 characters.'),
});

export const shoppingItemInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Item name is required.').max(140),
  quantity: z.number().finite().min(0).max(50000).nullable().optional().default(null),
  unit: z.string().trim().max(32).nullable().optional().default(null),
  category: z.enum(COOKING_CATEGORIES).optional(),
  recipe_id: z.string().uuid().nullable().optional().default(null),
});

export const logRecipeMealSchema = z.object({
  recipeId: z.string().uuid(),
  meal: z.enum(MEAL_TYPES),
  logDate: isoDateSchema,
  servings: z.number().finite().min(0.25).max(12),
  deductPantry: z.boolean(),
  rating: z.number().int().min(1).max(5).nullable(),
});

export const eatingOutCostSchema = z.object({
  cost: z
    .number()
    .finite()
    .min(0, 'Cost cannot be negative.')
    .max(10000, 'Please enter a realistic meal cost.')
    .nullable(),
});

export const customRecipeFormSchema = z.object({
  title: z.string().trim().min(2, 'Recipe title is required.').max(160),
  description: z.string().trim().max(400).nullable().optional().default(null),
  cuisine: z.string().trim().max(60).nullable().optional().default(null),
  servings: z.number().int().min(1).max(24).default(2),
  prep_min: z.number().int().min(0).max(300).default(10),
  cook_min: z.number().int().min(0).max(300).default(15),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('easy'),
  ingredientsText: z
    .string()
    .trim()
    .min(2, 'Add at least one ingredient (e.g. "200g paneer, 2 tomatoes").'),
  stepsText: z.string().trim().min(3, 'Add at least one cooking step.'),
});

export type PantryItemFormInput = z.infer<typeof pantryItemFormSchema>;
export type PantryQuickAddInput = z.infer<typeof pantryQuickAddSchema>;
export type ShoppingItemInput = z.infer<typeof shoppingItemInputSchema>;
export type LogRecipeMealInput = z.infer<typeof logRecipeMealSchema>;
export type CustomRecipeFormInput = z.infer<typeof customRecipeFormSchema>;
