import { describe, expect, it } from 'vitest';
import {
  resolveFoodRequestSchema,
  saveMealLogSchema,
  waterLogSchema,
  weightLogSchema,
} from '@/features/food/log-schemas';

describe('Phase 3 logging Zod schemas', () => {
  it('validates /api/food/resolve input', () => {
    expect(
      resolveFoodRequestSchema.safeParse({
        text: '2 roti, 1 bowl dal',
        meal_type: 'lunch',
        date: '2026-12-16',
      }).success,
    ).toBe(true);

    expect(resolveFoodRequestSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(
      resolveFoodRequestSchema.safeParse({
        text: 'oats',
        date: '16-12-2026',
      }).success,
    ).toBe(false);
  });

  it('validates saveMealLogSchema with item snapshots', () => {
    const valid = saveMealLogSchema.safeParse({
      mealLogId: '11111111-1111-4111-8111-111111111111',
      logDate: '2026-12-16',
      meal: 'breakfast',
      isHomeCooked: true,
      items: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          food_id: '33333333-3333-4333-8333-333333333333',
          name: 'Whole wheat roti',
          quantity: 2,
          unit: 'piece',
          grams: 80,
          kcal: 237.6,
          protein_g: 7.8,
          carbs_g: 44.6,
          fat_g: 3,
          fiber_g: 6.6,
          source: 'db',
          match_confidence: 1,
        },
      ],
    });
    expect(valid.success).toBe(true);

    const emptyItems = saveMealLogSchema.safeParse({
      mealLogId: '11111111-1111-4111-8111-111111111111',
      logDate: '2026-12-16',
      meal: 'breakfast',
      isHomeCooked: true,
      items: [],
    });
    expect(emptyItems.success).toBe(false);
  });

  it('enforces waterLogSchema bounds (1..3000 ml)', () => {
    expect(
      waterLogSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        logDate: '2026-12-16',
        amountMl: 250,
      }).success,
    ).toBe(true);

    expect(
      waterLogSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        logDate: '2026-12-16',
        amountMl: 3500,
      }).success,
    ).toBe(false);
  });

  it('enforces weightLogSchema bounds (20..500 kg)', () => {
    expect(
      weightLogSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        logDate: '2026-12-16',
        weightKg: 74.2,
        note: 'Morning weigh-in',
      }).success,
    ).toBe(true);

    expect(
      weightLogSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        logDate: '2026-12-16',
        weightKg: 10,
        note: null,
      }).success,
    ).toBe(false);
  });
});
