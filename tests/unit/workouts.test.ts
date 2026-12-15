import { describe, expect, it } from 'vitest';
import {
  buildExercisePrBaseline,
  computeSessionVolumeKg,
  computeSetVolumeKg,
  computeWeeklyMuscleVolume,
  estimate1RM,
  estimateWorkoutCaloriesBurned,
  evaluateSessionSets,
  evaluateSetAgainstBaseline,
  formatDurationCompact,
  matchesMuscleFilter,
} from '@/lib/nutrition';

describe('estimate1RM', () => {
  it('returns 0 for non-positive weight or reps', () => {
    expect(estimate1RM(0, 8)).toBe(0);
    expect(estimate1RM(60, 0)).toBe(0);
    expect(estimate1RM(-10, 5)).toBe(0);
  });

  it('returns weight directly for 1 rep', () => {
    expect(estimate1RM(100, 1)).toBe(100);
  });

  it('computes Epley 1RM for multi-rep sets', () => {
    // 70 * (1 + 6/30) = 70 * 1.2 = 84
    expect(estimate1RM(70, 6)).toBe(84);
    // 60 * (1 + 10/30) = 80
    expect(estimate1RM(60, 10)).toBe(80);
  });
});

describe('volume helpers', () => {
  it('excludes warm-up sets from volume calculations', () => {
    expect(computeSetVolumeKg(40, 10, true)).toBe(0);
    expect(computeSetVolumeKg(60, 8, false)).toBe(480);

    expect(
      computeSessionVolumeKg([
        { weight_kg: 40, reps: 10, is_warmup: true },
        { weight_kg: 60, reps: 8, is_warmup: false },
        { weight_kg: 62.5, reps: 8, is_warmup: false },
      ]),
    ).toBe(980);
  });

  it('aggregates weekly volume by primary muscle', () => {
    const summary = computeWeeklyMuscleVolume([
      { primary_muscle: 'chest', weight_kg: 60, reps: 10, is_warmup: false },
      { primary_muscle: 'chest', weight_kg: 40, reps: 10, is_warmup: true },
      { primary_muscle: 'shoulders', weight_kg: 30, reps: 10, is_warmup: false },
      { primary_muscle: 'shoulders', weight_kg: 30, reps: 10, is_warmup: false },
    ]);

    expect(summary).toEqual([
      { muscle: 'shoulders', sets: 2, volumeKg: 600 },
      { muscle: 'chest', sets: 1, volumeKg: 600 },
    ]);
  });
});

describe('PR detection', () => {
  it('treats first-ever sets as baseline rather than a PR', () => {
    const baseline = buildExercisePrBaseline([]);
    const eval1 = evaluateSetAgainstBaseline(
      { weightKg: 60, reps: 8, isWarmup: false },
      baseline,
    );
    expect(eval1.isPr).toBe(false);
    expect(eval1.est1Rm).toBe(76);
  });

  it('never marks warmup sets as PRs', () => {
    const baseline = buildExercisePrBaseline([
      { exercise_id: 'ex1', weight_kg: 50, reps: 5, is_warmup: false },
    ]);
    const res = evaluateSetAgainstBaseline(
      { weightKg: 80, reps: 10, isWarmup: true },
      baseline,
    );
    expect(res.isPr).toBe(false);
    expect(res.est1Rm).toBe(0);
  });

  it('detects weight, rep, and 1RM PRs against prior history', () => {
    const baseline = buildExercisePrBaseline([
      { exercise_id: 'bench', weight_kg: 60, reps: 8, is_warmup: false },
    ]);

    // Same weight, more reps -> Rep PR + 1RM PR
    const repPr = evaluateSetAgainstBaseline(
      { weightKg: 60, reps: 10, isWarmup: false },
      baseline,
    );
    expect(repPr.isPr).toBe(true);
    expect(repPr.kinds).toContain('reps');
    expect(repPr.kinds).toContain('1rm');

    // Heavier weight, higher 1RM -> Weight PR + 1RM PR
    const weightPr = evaluateSetAgainstBaseline(
      { weightKg: 70, reps: 6, isWarmup: false },
      baseline,
    );
    expect(weightPr.isPr).toBe(true);
    expect(weightPr.kinds).toEqual(['weight', '1rm']);
    expect(weightPr.est1Rm).toBe(84);
  });

  it('picks the strongest PR per exercise across a multi-set session', () => {
    const prior = new Map([
      [
        'bench',
        [{ exercise_id: 'bench', weight_kg: 60, reps: 8, is_warmup: false }],
      ],
    ]);

    const { evaluatedSets, exercisePrs } = evaluateSessionSets(
      [
        {
          id: 's0',
          exercise_id: 'bench',
          exercise_position: 0,
          set_index: 0,
          weight_kg: 40,
          reps: 10,
          duration_sec: null,
          distance_m: null,
          rpe: null,
          is_warmup: true,
        },
        {
          id: 's1',
          exercise_id: 'bench',
          exercise_position: 0,
          set_index: 1,
          weight_kg: 65,
          reps: 8,
          duration_sec: null,
          distance_m: null,
          rpe: null,
          is_warmup: false,
        },
        {
          id: 's2',
          exercise_id: 'bench',
          exercise_position: 0,
          set_index: 2,
          weight_kg: 70,
          reps: 6,
          duration_sec: null,
          distance_m: null,
          rpe: null,
          is_warmup: false,
        },
      ],
      prior,
    );

    expect(evaluatedSets[0]?.is_pr).toBe(false);
    expect(evaluatedSets[1]?.is_pr).toBe(true);
    expect(evaluatedSets[2]?.is_pr).toBe(true);
    expect(exercisePrs).toHaveLength(1);
    expect(exercisePrs[0]?.set_id).toBe('s2');
    expect(exercisePrs[0]?.est_1rm).toBe(84);
  });
});

describe('estimateWorkoutCaloriesBurned', () => {
  it('computes MET-based kcal burned for strength and cardio', () => {
    // 60 min (3600s) at MET 5.0 and 70 kg = 350 kcal
    const strengthKcal = estimateWorkoutCaloriesBurned({
      totalDurationSec: 3600,
      bodyWeightKg: 70,
      exercises: [
        { isCardio: false, met: 5.0, explicitDurationSec: 0, workingSetCount: 4 },
      ],
    });
    expect(strengthKcal).toBe(350);

    // 30 min cardio at MET 9.8 and 80 kg = 9.8 * 80 * 0.5 = 392 kcal
    const cardioKcal = estimateWorkoutCaloriesBurned({
      totalDurationSec: 1800,
      bodyWeightKg: 80,
      exercises: [
        { isCardio: true, met: 9.8, explicitDurationSec: 1800, workingSetCount: 1 },
      ],
    });
    expect(cardioKcal).toBe(392);
  });

  it('returns 0 when duration is 0', () => {
    expect(
      estimateWorkoutCaloriesBurned({
        totalDurationSec: 0,
        bodyWeightKg: 75,
        exercises: [],
      }),
    ).toBe(0);
  });
});

describe('workout filter and formatting helpers', () => {
  it('groups muscle filters accurately', () => {
    expect(matchesMuscleFilter('biceps', 'Arms')).toBe(true);
    expect(matchesMuscleFilter('triceps', 'Arms')).toBe(true);
    expect(matchesMuscleFilter('glutes', 'Legs')).toBe(true);
    expect(matchesMuscleFilter('chest', 'Arms')).toBe(false);
    expect(matchesMuscleFilter('chest', 'All')).toBe(true);
  });

  it('formats durations cleanly', () => {
    expect(formatDurationCompact(75)).toBe('01:15');
    expect(formatDurationCompact(3661)).toBe('1:01:01');
  });
});
