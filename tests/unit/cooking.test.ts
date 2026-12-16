import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkRecipeSafety,
  computeHomeCookingStats,
  computePantryDeductions,
  computePantryMatch,
  filterSafeRecipes,
  getPantryExpiryStatus,
  scoreRecipeCandidate,
  type PantryCandidate,
  type RecipeSafetyInput,
} from '@/lib/nutrition';

describe('Phase 7 cooking allergen and diet safety filter', () => {
  const peanutSalad: RecipeSafetyInput = {
    title: 'Crunchy Peanut Cucumber Salad',
    description: 'Refreshing diced cucumber with roasted peanuts.',
    ingredients: [
      { name: 'Cucumber', quantity: 200, unit: 'g', grams: 200 },
      { name: 'Peanuts', quantity: 40, unit: 'g', grams: 40 },
    ],
  };

  const paneerBhurji: RecipeSafetyInput = {
    title: 'Paneer Bhurji with Toast',
    description: 'Scrambled cottage cheese on bread.',
    ingredients: [
      { name: 'Paneer', quantity: 200, unit: 'g', grams: 200 },
      { name: 'Whole wheat bread', quantity: 2, unit: 'slice', grams: 56 },
    ],
  };

  const chickpeaBowl: RecipeSafetyInput = {
    title: 'Chickpea & Spinach Bowl',
    description: 'Warm chickpeas with green peas and almond milk drizzle.',
    ingredients: [
      { name: 'Chickpeas', quantity: 200, unit: 'g', grams: 200 },
      { name: 'Green peas', quantity: 60, unit: 'g', grams: 60 },
      { name: 'Spinach', quantity: 100, unit: 'g', grams: 100 },
      { name: 'Almond milk', quantity: 50, unit: 'ml', grams: 50 },
    ],
  };

  const eggToast: RecipeSafetyInput = {
    title: 'Boiled Eggs and Avocado Toast',
    ingredients: [
      { name: 'Eggs', quantity: 2, unit: 'piece', grams: 100 },
      { name: 'Whole wheat bread', quantity: 2, unit: 'slice', grams: 56 },
    ],
  };

  const salmonDinner: RecipeSafetyInput = {
    title: 'Baked Salmon and Broccoli',
    ingredients: [
      { name: 'Salmon', quantity: 200, unit: 'g', grams: 200 },
      { name: 'Broccoli', quantity: 150, unit: 'g', grams: 150 },
    ],
  };

  const chickenBowl: RecipeSafetyInput = {
    title: 'Grilled Chicken Quinoa Bowl',
    ingredients: [
      { name: 'Chicken breast', quantity: 200, unit: 'g', grams: 200 },
      { name: 'Quinoa', quantity: 80, unit: 'g', grams: 80 },
    ],
  };

  it('rejects peanut recipes for peanut allergy without falsely rejecting green peas', () => {
    expect(checkRecipeSafety(peanutSalad, { allergies: ['peanuts'] }).safe).toBe(false);
    expect(checkRecipeSafety(chickpeaBowl, { allergies: ['peanuts'] }).safe).toBe(true);
  });

  it('rejects dairy recipes (paneer/milk/butter) while allowing plant milks', () => {
    expect(checkRecipeSafety(paneerBhurji, { allergies: ['dairy'] }).safe).toBe(false);
    expect(checkRecipeSafety(chickpeaBowl, { allergies: ['dairy'] }).safe).toBe(true);
    expect(checkRecipeSafety(chickpeaBowl, { allergies: ['almond'] }).safe).toBe(false);
  });

  it('checks food aliases on ingredients for hidden allergen names', () => {
    const disguisedDish: RecipeSafetyInput = {
      title: 'Protein Chilla',
      ingredients: [
        {
          name: 'Groundnut paste',
          aliases: ['peanut butter', 'peanut'],
          quantity: 1,
          unit: 'tbsp',
          grams: 15,
        },
      ],
    };
    expect(checkRecipeSafety(disguisedDish, { allergies: ['peanut'] }).safe).toBe(false);
  });

  it('enforces vegan, vegetarian, eggetarian, and pescatarian diets strictly', () => {
    const all = [paneerBhurji, chickpeaBowl, eggToast, salmonDinner, chickenBowl];

    expect(filterSafeRecipes(all, { diet: 'vegan' }).map((r) => r.title)).toEqual([
      'Chickpea & Spinach Bowl',
    ]);
    expect(filterSafeRecipes(all, { diet: 'vegetarian' }).map((r) => r.title)).toEqual([
      'Paneer Bhurji with Toast',
      'Chickpea & Spinach Bowl',
    ]);
    expect(filterSafeRecipes(all, { diet: 'eggetarian' }).map((r) => r.title)).toEqual([
      'Paneer Bhurji with Toast',
      'Chickpea & Spinach Bowl',
      'Boiled Eggs and Avocado Toast',
    ]);
    expect(filterSafeRecipes(all, { diet: 'pescatarian' }).map((r) => r.title)).toEqual([
      'Paneer Bhurji with Toast',
      'Chickpea & Spinach Bowl',
      'Boiled Eggs and Avocado Toast',
      'Baked Salmon and Broccoli',
    ]);
  });

  it('enforces gluten allergy against whole wheat bread and rotis', () => {
    expect(checkRecipeSafety(paneerBhurji, { allergies: ['gluten'] }).safe).toBe(false);
    expect(checkRecipeSafety(salmonDinner, { allergies: ['gluten'] }).safe).toBe(true);
  });
});

describe('Phase 7 pantry matching, scoring, expiry, deductions, and stats', () => {
  const today = '2026-12-16';

  const pantry: PantryCandidate[] = [
    {
      id: 'p1',
      food_id: null,
      name: 'Paneer',
      quantity: 250,
      unit: 'g',
      grams: 250,
      expires_on: '2026-12-18', // 2 days left -> expiring soon
      is_staple: false,
    },
    {
      id: 'p2',
      food_id: null,
      name: 'Onions',
      quantity: 3,
      unit: 'piece',
      grams: 300,
      expires_on: null,
      is_staple: false,
    },
    {
      id: 'p3',
      food_id: null,
      name: 'Olive oil',
      quantity: 500,
      unit: 'ml',
      grams: 500,
      expires_on: null,
      is_staple: true,
    },
    {
      id: 'p4',
      food_id: null,
      name: 'Expired milk',
      quantity: 200,
      unit: 'ml',
      grams: 200,
      expires_on: '2026-12-14', // expired
      is_staple: false,
    },
  ];

  it('classifies expiry status accurately', () => {
    expect(getPantryExpiryStatus('2026-12-14', today)).toBe('expired');
    expect(getPantryExpiryStatus('2026-12-16', today)).toBe('expiring_soon');
    expect(getPantryExpiryStatus('2026-12-19', today)).toBe('expiring_soon');
    expect(getPantryExpiryStatus('2026-12-25', today)).toBe('fresh');
    expect(getPantryExpiryStatus(null, today)).toBe('none');
  });

  it('matches pantry items, treats staples/water as present, and flags expiring items', () => {
    const match = computePantryMatch(
      [
        { name: 'Fresh paneer', quantity: 200, unit: 'g', grams: 200 },
        { name: 'Onion', quantity: 1, unit: 'piece', grams: 100 },
        { name: 'Olive oil', quantity: 1, unit: 'tbsp', grams: 14 },
        { name: 'Tomatoes', quantity: 2, unit: 'piece', grams: 180 },
      ],
      pantry,
      today,
    );

    expect(match.haveCount).toBe(3);
    expect(match.missing).toHaveLength(1);
    expect(match.missing[0]?.ingredient.name).toBe('Tomatoes');
    expect(match.usesExpiringItem).toBe(true);
    expect(match.pantryMatchRatio).toBeCloseTo(314 / 494, 2);
  });

  it('scores higher when pantry match, calorie fit, protein fit, time fit, and expiry align', () => {
    const strong = scoreRecipeCandidate({
      pantryMatchRatio: 1,
      kcalPerServing: 450,
      proteinPerServing: 30,
      totalMinutes: 15,
      usesExpiringItem: true,
      remainingKcal: 700,
      remainingProteinG: 60,
      maxMinutes: 30,
    });

    const weak = scoreRecipeCandidate({
      pantryMatchRatio: 0.2,
      kcalPerServing: 950,
      proteinPerServing: 8,
      totalMinutes: 60,
      usesExpiringItem: false,
      remainingKcal: 500,
      remainingProteinG: 60,
      maxMinutes: 30,
    });

    expect(strong.score).toBeGreaterThan(weak.score);
    expect(strong.expiryBonus).toBe(1);
    expect(weak.expiryBonus).toBe(0);
  });

  it('computes pantry deductions without dropping grams or quantity below 0 or touching staples', () => {
    const deductions = computePantryDeductions({
      ingredients: [
        { name: 'Paneer', quantity: 300, unit: 'g', grams: 300 },
        { name: 'Onion', quantity: 1, unit: 'piece', grams: 100 },
        { name: 'Olive oil', quantity: 1, unit: 'tbsp', grams: 14 },
      ],
      recipeServings: 2,
      cookedServings: 2,
      pantryItems: pantry,
    });

    const paneerDeduction = deductions.find((d) => d.pantryItemId === 'p1');
    const onionDeduction = deductions.find((d) => d.pantryItemId === 'p2');
    const oilDeduction = deductions.find((d) => d.pantryItemId === 'p3');

    expect(paneerDeduction?.nextGrams).toBe(0);
    expect(paneerDeduction?.nextQuantity).toBe(0);
    expect(onionDeduction?.nextGrams).toBe(200);
    expect(onionDeduction?.nextQuantity).toBe(2);
    expect(oilDeduction).toBeUndefined();
  });

  it('computes home-cooking ratio, streak, and optional money saved', () => {
    const stats = computeHomeCookingStats({
      meals: [
        { log_date: '2026-12-16', is_home_cooked: true },
        { log_date: '2026-12-15', is_home_cooked: true },
        { log_date: '2026-12-14', is_home_cooked: true },
        { log_date: '2026-12-14', is_home_cooked: false },
      ],
      cookedDates: ['2026-12-13'],
      todayIso: '2026-12-16',
      eatingOutAvgCost: 12.5,
    });

    expect(stats.homeCookedMeals).toBe(3);
    expect(stats.eatingOutMeals).toBe(1);
    expect(stats.homeCookedRatioPct).toBe(75);
    expect(stats.cookingStreakDays).toBe(4);
    expect(stats.estimatedMoneySaved).toBe(37.5);
  });

  it('validates that supabase/seed/recipes.json contains at least 60 unique curated recipes', () => {
    const jsonText = readFileSync(
      resolve(process.cwd(), 'supabase/seed/recipes.json'),
      'utf8',
    );
    const parsed = JSON.parse(jsonText) as {
      title: string;
      ingredients: unknown[];
      steps: unknown[];
    }[];
    expect(parsed.length).toBeGreaterThanOrEqual(60);
    const titles = new Set(parsed.map((r) => r.title.toLowerCase()));
    expect(titles.size).toBe(parsed.length);
    for (const recipe of parsed) {
      expect(recipe.ingredients.length).toBeGreaterThan(0);
      expect(recipe.steps.length).toBeGreaterThan(0);
    }
  });
});
