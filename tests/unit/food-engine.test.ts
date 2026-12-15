import { describe, expect, it } from 'vitest';
import {
  normalizeText,
  parseFoodSegment,
  rankCandidates,
  resolveGramsForUnit,
  splitMealInput,
  type FoodCandidate,
} from '@/lib/food-engine';

describe('Food Engine v1 core unit tests', () => {
  it('normalizes accents, case, and unicode fractions', () => {
    expect(normalizeText('  Café   Latté  ')).toBe('cafe latte');
    expect(normalizeText('½ cup Rolled Oats')).toBe('1/2 cup rolled oats');
    expect(normalizeText('1½ tbsp')).toBe('1 1/2 tbsp');
  });

  it('splits multi-item inputs while preserving compound dishes', () => {
    expect(splitMealInput('2 roti, 1 bowl dal + paneer bhurji')).toEqual([
      '2 roti',
      '1 bowl dal',
      'paneer bhurji',
    ]);
    expect(splitMealInput('2 eggs and toast with butter')).toEqual([
      '2 eggs',
      'toast with butter',
    ]);
    expect(splitMealInput('mac and cheese, 1 apple')).toEqual([
      'mac and cheese',
      '1 apple',
    ]);
  });

  it('parses attached units, trailing units, fractions, and number words', () => {
    expect(parseFoodSegment('100g rice')).toMatchObject({
      quantity: 100,
      unit: 'g',
      phrase: 'rice',
    });
    expect(parseFoodSegment('oats 60g')).toMatchObject({
      quantity: 60,
      unit: 'g',
      phrase: 'oats',
    });
    expect(parseFoodSegment('1 1/2 tbsp olive oil')).toMatchObject({
      quantity: 1.5,
      unit: 'tbsp',
      phrase: 'olive oil',
    });
    expect(parseFoodSegment('two boiled eggs')).toMatchObject({
      quantity: 2,
      unit: 'piece',
      phrase: 'boiled egg',
    });
    expect(parseFoodSegment('1 katori dal')).toMatchObject({
      quantity: 1,
      unit: 'bowl',
      phrase: 'dal',
    });
  });

  it('resolves grams in order: food_units -> generic_units -> default_serving_g', () => {
    // 1. food_units exact match
    const roti = resolveGramsForUnit({
      quantity: 2,
      unit: 'piece',
      foodUnits: [{ unit: 'piece', grams: 40 }],
      defaultServingG: 40,
      phraseLabel: 'roti',
    });
    expect(roti.gramsPerUnit).toBe(40);
    expect(roti.totalGrams).toBe(80);
    expect(roti.assumed).toBe(false);

    // 2. generic_units fallback
    const bowlFallback = resolveGramsForUnit({
      quantity: 1,
      unit: 'bowl',
      foodUnits: [],
      defaultServingG: 150,
    });
    expect(bowlFallback.gramsPerUnit).toBe(250);
    expect(bowlFallback.assumed).toBe(true);

    // 3. unknown piece falls back to default_serving_g and flags assumed
    const pieceFallback = resolveGramsForUnit({
      quantity: 2,
      unit: 'piece',
      foodUnits: [],
      defaultServingG: 55,
      phraseLabel: 'cookie',
    });
    expect(pieceFallback.gramsPerUnit).toBe(55);
    expect(pieceFallback.totalGrams).toBe(110);
    expect(pieceFallback.assumed).toBe(true);
    expect(pieceFallback.assumptionNote).toContain('Assumed');
  });

  it('ranks exact alias matches above partial matches', () => {
    const candidates: FoodCandidate[] = [
      {
        id: '1',
        name: 'Dal makhani',
        brand: 'Homemade',
        cuisine: 'Indian',
        kcal_100: 148,
        protein_100: 5.5,
        carbs_100: 14,
        fat_100: 7.6,
        fiber_100: 3.6,
        is_liquid: false,
        default_serving_g: 200,
        default_serving_label: '1 bowl (200 g)',
        source: 'seed',
        verified: true,
        aliases: ['black dal'],
      },
      {
        id: '2',
        name: 'Toor dal tadka',
        brand: 'Homemade',
        cuisine: 'Indian',
        kcal_100: 116,
        protein_100: 5.8,
        carbs_100: 14.2,
        fat_100: 3.8,
        fiber_100: 3.4,
        is_liquid: false,
        default_serving_g: 200,
        default_serving_label: '1 bowl (200 g)',
        source: 'seed',
        verified: true,
        aliases: ['dal', 'yellow dal'],
      },
    ];

    const ranked = rankCandidates('dal', candidates);
    expect(ranked[0]?.candidate.id).toBe('2');
    expect(ranked[0]?.score).toBe(1);
  });

  it('treats multi-word dishes with a missing modifier as a miss rather than matching generic aliases', () => {
    const candidates: FoodCandidate[] = [
      {
        id: 'plain-paratha',
        name: 'Plain wheat paratha',
        brand: 'Homemade',
        cuisine: 'Indian',
        kcal_100: 326,
        protein_100: 7.5,
        carbs_100: 46,
        fat_100: 12,
        fiber_100: 3.5,
        is_liquid: false,
        default_serving_g: 65,
        default_serving_label: '1 piece (65 g)',
        source: 'seed',
        verified: true,
        score: 0.4,
        aliases: ['paratha'],
      },
    ];

    const ranked = rankCandidates('sattu paratha', candidates);
    expect(ranked).toHaveLength(0);
  });
});
