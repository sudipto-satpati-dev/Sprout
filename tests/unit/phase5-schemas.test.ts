import { describe, expect, it } from 'vitest';
import {
  bodyMeasurementInputSchema,
  progressPhotoMetaSchema,
} from '@/features/body/schemas';
import { dailyCheckinSchema } from '@/features/checkins/schemas';
import { habitFormSchema, habitLogMutationSchema } from '@/features/habits/schemas';

const SAMPLE_UUID = '11111111-1111-4111-8111-111111111111';

describe('Phase 5 Zod schemas', () => {
  it('validates body measurements and requires at least one metric', () => {
    expect(
      bodyMeasurementInputSchema.safeParse({
        id: SAMPLE_UUID,
        logDate: '2026-12-16',
        waistCm: 82.5,
        chestCm: null,
        hipsCm: null,
        armCm: null,
        thighCm: null,
        bodyFatPct: null,
      }).success,
    ).toBe(true);

    expect(
      bodyMeasurementInputSchema.safeParse({
        id: SAMPLE_UUID,
        logDate: '2026-12-16',
        waistCm: null,
        chestCm: null,
        hipsCm: null,
        armCm: null,
        thighCm: null,
        bodyFatPct: null,
      }).success,
    ).toBe(false);

    expect(
      progressPhotoMetaSchema.safeParse({
        id: SAMPLE_UUID,
        logDate: '2026-12-16',
        angle: 'front',
      }).success,
    ).toBe(true);
  });

  it('validates habit forms and numeric target requirement', () => {
    expect(
      habitFormSchema.safeParse({
        name: 'Walk 8,000 steps',
        icon: 'footprints',
        color: 'green',
        kind: 'numeric',
        targetValue: 8000,
        unit: 'steps',
        schedule: { type: 'daily' },
        reminderTime: '08:00',
      }).success,
    ).toBe(true);

    expect(
      habitFormSchema.safeParse({
        name: 'Walk 8,000 steps',
        icon: 'footprints',
        color: 'green',
        kind: 'numeric',
        targetValue: null,
        unit: 'steps',
        schedule: { type: 'daily' },
        reminderTime: null,
      }).success,
    ).toBe(false);

    expect(
      habitLogMutationSchema.safeParse({
        id: SAMPLE_UUID,
        habitId: SAMPLE_UUID,
        logDate: '2026-12-16',
        value: 1,
        status: 'skipped_protected',
      }).success,
    ).toBe(true);
  });

  it('validates daily check-ins', () => {
    expect(
      dailyCheckinSchema.safeParse({
        id: SAMPLE_UUID,
        logDate: '2026-12-16',
        sleepHours: 7.5,
        bedTime: '23:15',
        wakeTime: '06:45',
        mood: 4,
        energy: 4,
        stress: 2,
        steps: null,
        note: 'Slept well',
        isRestDay: false,
        isSickDay: false,
      }).success,
    ).toBe(true);

    expect(
      dailyCheckinSchema.safeParse({
        id: SAMPLE_UUID,
        logDate: '2026-12-16',
        sleepHours: 25,
        bedTime: null,
        wakeTime: null,
        mood: 6,
        energy: null,
        stress: null,
        steps: null,
        note: null,
        isRestDay: false,
        isSickDay: false,
      }).success,
    ).toBe(false);
  });
});
