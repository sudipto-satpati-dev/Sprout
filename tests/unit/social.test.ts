import { describe, expect, it } from 'vitest';
import {
  createChallengeSchema,
  createGroupSchema,
  joinGroupSchema,
  reactionInputSchema,
  sendFriendRequestSchema,
  shareSettingsSchema,
} from '@/features/groups/schemas';
import {
  computeLeaderboardScore,
  DEFAULT_SHARE_SETTINGS,
  getShareKeyForChallengeMetric,
  maskLeaderboardMetrics,
  normalizeShareSettings,
  type LeaderboardRawMetrics,
  type ShareSettings,
} from '@/lib/nutrition';

describe('social leaderboard scoring and privacy masking', () => {
  const sampleMetrics: LeaderboardRawMetrics = {
    workouts: 4,
    habit_pct: 80,
    water_days: 5,
    logging_days: 6,
    streak: 12,
    home_meals: 9,
  };

  it('computes full score when all categories are shared', () => {
    const allShared: ShareSettings = {
      habits: true,
      workouts: true,
      water: true,
      streaks: true,
      home_cooking: true,
      calories: true,
      weight: false,
      photos: false,
    };

    // 4*10 + 80*0.5 + 5*3 + 6*2 + 9*1 = 40 + 40 + 15 + 12 + 9 = 116
    expect(computeLeaderboardScore(sampleMetrics, allShared)).toBe(116);
  });

  it('caps weekly metrics cleanly', () => {
    const allShared: ShareSettings = {
      ...DEFAULT_SHARE_SETTINGS,
      calories: true,
    };
    const extreme: LeaderboardRawMetrics = {
      workouts: 20,
      habit_pct: 150,
      water_days: 14,
      logging_days: 14,
      streak: 100,
      home_meals: 50,
    };

    // 7*10 + 100*0.5 + 7*3 + 7*2 + 21*1 = 70 + 50 + 21 + 14 + 21 = 176
    expect(computeLeaderboardScore(extreme, allShared)).toBe(176);
  });

  it('excludes private categories from both masked metrics and visible score', () => {
    const onlyWorkoutsAndWater: ShareSettings = {
      habits: false,
      workouts: true,
      water: true,
      streaks: false,
      home_cooking: false,
      calories: false,
      weight: false,
      photos: false,
    };

    const masked = maskLeaderboardMetrics(sampleMetrics, onlyWorkoutsAndWater);
    expect(masked).toEqual({
      workouts: 4,
      habit_pct: null,
      water_days: 5,
      logging_days: null,
      streak: null,
      home_meals: null,
    });

    // 4*10 + 5*3 = 55 (habits, calories/logging_days, home_meals excluded)
    expect(computeLeaderboardScore(sampleMetrics, onlyWorkoutsAndWater)).toBe(55);
  });

  it('defaults sensitive categories (calories, weight, photos) to false', () => {
    const normalized = normalizeShareSettings(null);
    expect(normalized).toEqual({
      habits: true,
      workouts: true,
      water: true,
      streaks: true,
      home_cooking: true,
      calories: false,
      weight: false,
      photos: false,
    });
  });

  it('maps challenge metrics to share_settings keys', () => {
    expect(getShareKeyForChallengeMetric('workouts')).toBe('workouts');
    expect(getShareKeyForChallengeMetric('water_days')).toBe('water');
    expect(getShareKeyForChallengeMetric('habit_completion')).toBe('habits');
    expect(getShareKeyForChallengeMetric('home_meals')).toBe('home_cooking');
    expect(getShareKeyForChallengeMetric('logging_days')).toBe('calories');
  });
});

describe('social Zod schemas', () => {
  it('validates group creation and normalizes invite code', () => {
    const g = createGroupSchema.parse({
      name: '  Morning Warriors  ',
      description: '',
      icon: 'dumbbell',
    });
    expect(g.name).toBe('Morning Warriors');
    expect(g.description).toBeNull();
    expect(g.icon).toBe('dumbbell');

    const j = joinGroupSchema.parse({ code: ' ab12cd34 ' });
    expect(j.code).toBe('AB12CD34');
  });

  it('rejects challenge where end date precedes start date', () => {
    const res = createChallengeSchema.safeParse({
      groupId: '11111111-1111-4111-8111-111111111111',
      title: '5 workouts',
      metric: 'workouts',
      target: 5,
      startsOn: '2026-12-20',
      endsOn: '2026-12-15',
    });
    expect(res.success).toBe(false);
  });

  it('strips leading @ and validates username format', () => {
    const parsed = sendFriendRequestSchema.parse({ username: ' @Maya_Fit99 ' });
    expect(parsed.username).toBe('maya_fit99');

    const invalid = sendFriendRequestSchema.safeParse({ username: 'a!' });
    expect(invalid.success).toBe(false);
  });

  it('enforces reaction message length and non-empty payload', () => {
    const empty = reactionInputSchema.safeParse({
      groupId: null,
      toUserId: '11111111-1111-4111-8111-111111111111',
      eventType: 'friend_cheer',
      eventRef: null,
      emoji: null,
      message: null,
    });
    expect(empty.success).toBe(false);

    const validShare = shareSettingsSchema.safeParse(DEFAULT_SHARE_SETTINGS);
    expect(validShare.success).toBe(true);
  });
});
