import { describe, expect, it } from 'vitest';
import {
  getHabitRecommendations,
  normalizeHabitNameKey,
} from '@/features/habits/recommendations';
import { habitFormSchema } from '@/features/habits/schemas';

describe('habit recommendations', () => {
  it('returns valid habit templates for lose, gain, and maintain goals', () => {
    for (const goal of ['lose', 'gain', 'maintain'] as const) {
      const { forGoal, healthy, community } = getHabitRecommendations(goal);
      expect(forGoal.length).toBeGreaterThanOrEqual(3);
      expect(healthy.length).toBeGreaterThanOrEqual(4);
      expect(community.length).toBeGreaterThanOrEqual(4);

      for (const rec of [...forGoal, ...healthy, ...community]) {
        const parsed = habitFormSchema.safeParse(rec.template);
        expect(parsed.success, `Failed schema for ${rec.id}`).toBe(true);
      }
    }
  });

  it('tailors goal recommendations differently across lose vs gain', () => {
    const loseIds = getHabitRecommendations('lose').forGoal.map((r) => r.id);
    const gainIds = getHabitRecommendations('gain').forGoal.map((r) => r.id);
    expect(loseIds).not.toEqual(gainIds);
  });

  it('normalizes habit names for duplicate detection', () => {
    expect(normalizeHabitNameKey('  Walk   8,000 steps ')).toBe('walk 8,000 steps');
  });
});
