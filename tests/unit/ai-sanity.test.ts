import { describe, expect, it } from 'vitest';
import {
  AI_LOW_CONFIDENCE_THRESHOLD,
  computeAtwaterKcal,
  evaluateEstimateSanity,
  matchCategoryRange,
  type AiFoodEstimateItem,
} from '@/lib/ai';

function makeItem(overrides: Partial<AiFoodEstimateItem> = {}): AiFoodEstimateItem {
  return {
    phrase: 'sattu paratha',
    canonical_name: 'Sattu paratha',
    cuisine: 'Indian',
    is_liquid: false,
    kcal_100: 270,
    protein_100: 10.5,
    carbs_100: 38.0,
    fat_100: 8.5,
    fiber_100: 5.2,
    serving_grams: 90,
    serving_label: '1 piece (90 g)',
    confidence: 0.85,
    ...overrides,
  };
}

describe('AI nutrition sanity checks (05_AI_AND_FOOD_ENGINE.md §3)', () => {
  it('accepts realistic prepared food estimates with matching Atwater macros', () => {
    const item = makeItem();
    const res = evaluateEstimateSanity(item);
    expect(res.accepted).toBe(true);
    expect(res.shouldRetry).toBe(false);
    expect(res.lowConfidence).toBe(false);
    expect(res.adjustedConfidence).toBe(0.85);
    expect(res.hardFailures).toHaveLength(0);
    expect(res.warnings).toHaveLength(0);
  });

  it('rejects kcal_100 outside 0..900', () => {
    const tooHigh = evaluateEstimateSanity(
      makeItem({ kcal_100: 940, fat_100: 99, protein_100: 0, carbs_100: 0 }),
    );
    expect(tooHigh.accepted).toBe(false);
    expect(tooHigh.shouldRetry).toBe(true);
    expect(tooHigh.lowConfidence).toBe(true);

    const negative = evaluateEstimateSanity(makeItem({ kcal_100: -10 }));
    expect(negative.accepted).toBe(false);
    expect(negative.shouldRetry).toBe(true);
  });

  it('rejects protein + carbs + fat > 105 g per 100 g', () => {
    const res = evaluateEstimateSanity(
      makeItem({
        kcal_100: 450,
        protein_100: 40,
        carbs_100: 50,
        fat_100: 20, // sum = 110 > 105
      }),
    );
    expect(res.accepted).toBe(false);
    expect(res.shouldRetry).toBe(true);
    expect(res.hardFailures.some((f) => f.includes('exceeds 105'))).toBe(true);
  });

  it('rejects serving_grams outside 1..1500', () => {
    expect(evaluateEstimateSanity(makeItem({ serving_grams: 0.5 })).accepted).toBe(false);
    expect(evaluateEstimateSanity(makeItem({ serving_grams: 1800 })).accepted).toBe(
      false,
    );
    expect(evaluateEstimateSanity(makeItem({ serving_grams: 1500 })).accepted).toBe(true);
  });

  it('flags moderate Atwater mismatch (25%..55%) as low confidence and rejects extreme (>55%)', () => {
    // Raw Atwater = 4*10.5 + 4*38 + 9*8.5 = 42 + 152 + 76.5 = 270.5
    // Compare against kcal_100 = 195 (~38.7% diff) -> accepted with warning & lowConfidence
    const moderate = evaluateEstimateSanity(
      makeItem({ kcal_100: 195, fiber_100: 0, confidence: 0.85 }),
    );
    expect(computeAtwaterKcal(makeItem())).toBeCloseTo(270.5, 1);
    expect(moderate.accepted).toBe(true);
    expect(moderate.shouldRetry).toBe(true);
    expect(moderate.lowConfidence).toBe(true);
    expect(moderate.adjustedConfidence).toBeLessThan(AI_LOW_CONFIDENCE_THRESHOLD);

    // Extreme mismatch: kcal_100 = 100 vs Atwater ~268 (>160% off) -> rejected
    const extreme = evaluateEstimateSanity(makeItem({ kcal_100: 100, fiber_100: 0 }));
    expect(extreme.accepted).toBe(false);
    expect(extreme.shouldRetry).toBe(true);
  });

  it('allows fiber-rich foods via fiber-adjusted Atwater check', () => {
    // 100 g chia/bran-like item: carbs=42, fiber=34 -> net carbs=8, P=16, F=30
    // raw Atwater = 64 + 168 + 270 = 502; fiber-adjusted = 64 + 32 + 68 + 270 = 434
    const highFiber = makeItem({
      phrase: 'roasted flax seed mix',
      canonical_name: 'Roasted flax seed mix',
      kcal_100: 440,
      protein_100: 16,
      carbs_100: 42,
      fat_100: 30,
      fiber_100: 34,
      serving_grams: 30,
    });
    const res = evaluateEstimateSanity(highFiber);
    expect(res.accepted).toBe(true);
    expect(res.warnings).toHaveLength(0);
  });

  it('flags category range outliers for leafy vegetables and cooked rice', () => {
    expect(matchCategoryRange('Spinach, steamed')?.id).toBe('leafy_vegetables');
    expect(matchCategoryRange('Palak paneer')?.id).not.toBe('leafy_vegetables');

    const spinachOver = evaluateEstimateSanity(
      makeItem({
        phrase: 'steamed spinach',
        canonical_name: 'Steamed spinach',
        kcal_100: 110,
        protein_100: 4,
        carbs_100: 12,
        fat_100: 5,
        fiber_100: 3,
      }),
    );
    expect(spinachOver.accepted).toBe(true);
    expect(spinachOver.lowConfidence).toBe(true);
    expect(spinachOver.warnings.some((w) => w.includes('leafy vegetables'))).toBe(true);

    const riceWayOver = evaluateEstimateSanity(
      makeItem({
        phrase: 'steamed rice',
        canonical_name: 'Steamed rice',
        kcal_100: 350,
        protein_100: 7,
        carbs_100: 75,
        fat_100: 2,
        fiber_100: 1,
      }),
    );
    expect(riceWayOver.accepted).toBe(true);
    expect(riceWayOver.lowConfidence).toBe(true);
  });

  it('flags items with model confidence below 0.6 as low confidence', () => {
    const res = evaluateEstimateSanity(makeItem({ confidence: 0.45 }));
    expect(res.accepted).toBe(true);
    expect(res.lowConfidence).toBe(true);
    expect(res.adjustedConfidence).toBe(0.45);
  });
});
