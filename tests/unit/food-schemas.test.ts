import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createCustomFoodSchema,
  foodReportSchema,
  updateOwnedFoodSchema,
} from '@/features/food/schemas';
import {
  computeMacrosForGrams,
  computePer100gFromServing,
  parseAliasInput,
} from '@/lib/nutrition';
import { GENERIC_UNITS, parseFoodsCsv } from '../../supabase/seed/import-foods.mjs';

describe('food nutrition math helpers', () => {
  it('converts per-serving nutrition to per-100g values accurately', () => {
    const per100 = computePer100gFromServing({
      servingGrams: 45,
      kcal: 165,
      proteinG: 5.8,
      carbsG: 27.5,
      fatG: 3.2,
      fiberG: 4.1,
    });

    expect(per100.kcal_100).toBe(366.7);
    expect(per100.protein_100).toBe(12.9);
    expect(per100.carbs_100).toBe(61.1);
    expect(per100.fat_100).toBe(7.1);
    expect(per100.fiber_100).toBe(9.1);
  });

  it('throws when serving grams is zero or negative', () => {
    expect(() =>
      computePer100gFromServing({
        servingGrams: 0,
        kcal: 100,
        proteinG: 5,
        carbsG: 10,
        fatG: 2,
        fiberG: 1,
      }),
    ).toThrow();
  });

  it('scales per-100g macros deterministically by gram weight', () => {
    const scaled = computeMacrosForGrams(
      {
        kcal_100: 297,
        protein_100: 9.8,
        carbs_100: 55.8,
        fat_100: 3.7,
        fiber_100: 8.2,
      },
      80,
    );

    expect(scaled.grams).toBe(80);
    expect(scaled.kcal).toBe(237.6);
    expect(scaled.protein_g).toBe(7.8);
    expect(scaled.carbs_g).toBe(44.6);
    expect(scaled.fat_g).toBe(3);
    expect(scaled.fiber_g).toBe(6.6);
  });

  it('parses and deduplicates alternate food aliases', () => {
    expect(parseAliasInput('chapati, roti | Phulka, ROTI, a')).toEqual([
      'chapati',
      'roti',
      'Phulka',
    ]);
  });
});

describe('food validation schemas', () => {
  it('accepts a valid household-unit custom food', () => {
    const parsed = createCustomFoodSchema.safeParse({
      name: 'Homemade Besan Ladoo',
      brand: 'Homemade',
      cuisine: 'Indian',
      servingAmount: 1,
      servingUnit: 'piece',
      gramsPerUnit: 35,
      kcal: 155,
      proteinG: 3.2,
      carbsG: 18.4,
      fatG: 7.5,
      fiberG: 1.8,
      aliasesRaw: 'besan laddu, ladoo',
      shareWithCommunity: true,
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects custom food exceeding 950 kcal per 100g', () => {
    const parsed = createCustomFoodSchema.safeParse({
      name: 'Impossible Density Snack',
      servingAmount: 10,
      servingUnit: 'g',
      gramsPerUnit: 1,
      kcal: 120, // 1200 kcal / 100g
      proteinG: 0,
      carbsG: 0,
      fatG: 13,
      fiberG: 0,
    });

    expect(parsed.success).toBe(false);
  });

  it('validates food report payload', () => {
    const ok = foodReportSchema.safeParse({
      foodId: '11111111-1111-4111-8111-111111111111',
      reason: 'Calories per 100g look too high',
    });
    expect(ok.success).toBe(true);

    const tooShort = foodReportSchema.safeParse({
      foodId: '11111111-1111-4111-8111-111111111111',
      reason: 'bad',
    });
    expect(tooShort.success).toBe(false);
  });

  it('validates updateOwnedFoodSchema for editing AI foods in My foods', () => {
    const valid = updateOwnedFoodSchema.safeParse({
      name: 'Sattu paratha (edited)',
      brand: '',
      cuisine: 'Indian',
      servingAmount: 1,
      servingUnit: 'piece',
      gramsPerUnit: 95,
      kcal: 255,
      proteinG: 10.2,
      carbsG: 35.4,
      fatG: 8.1,
      fiberG: 4.8,
      aliasesRaw: 'sattu paratha, stuffed paratha',
    });
    expect(valid.success).toBe(true);

    const invalidDensity = updateOwnedFoodSchema.safeParse({
      name: 'Too dense',
      servingAmount: 10,
      servingUnit: 'g',
      gramsPerUnit: 1,
      kcal: 110, // 1100 kcal / 100g > 950
      proteinG: 0,
      carbsG: 0,
      fatG: 12,
      fiberG: 0,
    });
    expect(invalidDensity.success).toBe(false);
  });
});

describe('seed dataset integrity', () => {
  it('has at least 2000 valid foods including roti/chapati/phulka aliases', () => {
    const csvPath = resolve(process.cwd(), 'supabase/seed/foods.csv');
    const csvText = readFileSync(csvPath, 'utf8');
    const parsed = parseFoodsCsv(csvText);

    expect(parsed.length).toBeGreaterThanOrEqual(2000);

    const roti = parsed.find((row) => row.food.name === 'Whole wheat roti');
    expect(roti).toBeDefined();
    expect(roti?.aliases).toEqual(expect.arrayContaining(['chapati', 'roti', 'phulka']));
    expect(roti?.units).toEqual(
      expect.arrayContaining([expect.objectContaining({ unit: 'piece', grams: 40 })]),
    );
  });

  it('keeps piece and slice out of generic_units', () => {
    const unitNames = GENERIC_UNITS.map((u) => u.unit);
    expect(unitNames).toEqual(
      expect.arrayContaining(['g', 'ml', 'tsp', 'tbsp', 'cup', 'glass', 'bowl']),
    );
    expect(unitNames).not.toContain('piece');
    expect(unitNames).not.toContain('slice');
  });
});
