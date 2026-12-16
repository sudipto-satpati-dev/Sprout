export const SHARE_SETTING_KEYS = [
  'habits',
  'workouts',
  'water',
  'streaks',
  'home_cooking',
  'calories',
  'weight',
  'photos',
] as const;

export type ShareSettingKey = (typeof SHARE_SETTING_KEYS)[number];

export type ShareSettings = Record<ShareSettingKey, boolean>;

export const DEFAULT_SHARE_SETTINGS: ShareSettings = {
  habits: true,
  workouts: true,
  water: true,
  streaks: true,
  home_cooking: true,
  calories: false,
  weight: false,
  photos: false,
};

export interface ShareCategoryMeta {
  key: ShareSettingKey;
  label: string;
  description: string;
  defaultShared: boolean;
  sensitive: boolean;
}

export const SHARE_CATEGORY_META: ShareCategoryMeta[] = [
  {
    key: 'habits',
    label: 'Habits',
    description: 'Daily habit check-ins and completion',
    defaultShared: true,
    sensitive: false,
  },
  {
    key: 'workouts',
    label: 'Workouts',
    description: 'Completed sessions and PRs',
    defaultShared: true,
    sensitive: false,
  },
  {
    key: 'water',
    label: 'Water',
    description: 'Daily hydration goals',
    defaultShared: true,
    sensitive: false,
  },
  {
    key: 'streaks',
    label: 'Streaks',
    description: 'Active day streaks',
    defaultShared: true,
    sensitive: false,
  },
  {
    key: 'home_cooking',
    label: 'Home cooking',
    description: 'Home-cooked meal milestones',
    defaultShared: true,
    sensitive: false,
  },
  {
    key: 'calories',
    label: 'Calories',
    description: 'Daily calorie and macro totals',
    defaultShared: false,
    sensitive: false,
  },
  {
    key: 'weight',
    label: 'Weight',
    description: 'Body weight and measurements',
    defaultShared: false,
    sensitive: true,
  },
  {
    key: 'photos',
    label: 'Progress photos',
    description: 'Private progress photos',
    defaultShared: false,
    sensitive: true,
  },
];

export const LEADERBOARD_SCORING = {
  workoutPoints: 10,
  maxWeeklyWorkouts: 7,
  habitPctMultiplier: 0.5,
  maxHabitPct: 100,
  waterDayPoints: 3,
  maxWeeklyWaterDays: 7,
  loggingDayPoints: 2,
  maxWeeklyLoggingDays: 7,
  homeMealPoints: 1,
  maxWeeklyHomeMeals: 21,
} as const;

export const CHALLENGE_METRICS = [
  'workouts',
  'water_days',
  'habit_completion',
  'home_meals',
  'logging_days',
  'steps',
  'sleep_days',
] as const;

export type ChallengeMetric = (typeof CHALLENGE_METRICS)[number];

export interface LeaderboardRawMetrics {
  workouts: number | null;
  habit_pct: number | null;
  water_days: number | null;
  logging_days: number | null;
  streak: number | null;
  home_meals: number | null;
}

export function normalizeShareSettings(raw: unknown): ShareSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SHARE_SETTINGS };
  }
  const record = raw as Record<string, unknown>;
  return {
    habits:
      typeof record.habits === 'boolean' ? record.habits : DEFAULT_SHARE_SETTINGS.habits,
    workouts:
      typeof record.workouts === 'boolean'
        ? record.workouts
        : DEFAULT_SHARE_SETTINGS.workouts,
    water:
      typeof record.water === 'boolean' ? record.water : DEFAULT_SHARE_SETTINGS.water,
    streaks:
      typeof record.streaks === 'boolean'
        ? record.streaks
        : DEFAULT_SHARE_SETTINGS.streaks,
    home_cooking:
      typeof record.home_cooking === 'boolean'
        ? record.home_cooking
        : DEFAULT_SHARE_SETTINGS.home_cooking,
    calories:
      typeof record.calories === 'boolean'
        ? record.calories
        : DEFAULT_SHARE_SETTINGS.calories,
    weight:
      typeof record.weight === 'boolean' ? record.weight : DEFAULT_SHARE_SETTINGS.weight,
    photos:
      typeof record.photos === 'boolean' ? record.photos : DEFAULT_SHARE_SETTINGS.photos,
  };
}

/**
 * Masks raw metrics so any category disabled in shareSettings becomes null.
 */
export function maskLeaderboardMetrics(
  metrics: LeaderboardRawMetrics,
  shareSettings: ShareSettings,
): LeaderboardRawMetrics {
  return {
    workouts: shareSettings.workouts ? metrics.workouts : null,
    habit_pct: shareSettings.habits ? metrics.habit_pct : null,
    water_days: shareSettings.water ? metrics.water_days : null,
    logging_days: shareSettings.calories ? metrics.logging_days : null,
    streak: shareSettings.streaks ? metrics.streak : null,
    home_meals: shareSettings.home_cooking ? metrics.home_meals : null,
  };
}

/**
 * Computes transparent weekly leaderboard points using only the categories a member shares.
 * Matches the SQL formula in supabase/migrations/0014_social.sql.
 */
export function computeLeaderboardScore(
  metrics: LeaderboardRawMetrics,
  shareSettings: ShareSettings,
): number {
  const masked = maskLeaderboardMetrics(metrics, shareSettings);

  const workoutPts =
    masked.workouts !== null
      ? Math.min(Math.max(0, masked.workouts), LEADERBOARD_SCORING.maxWeeklyWorkouts) *
        LEADERBOARD_SCORING.workoutPoints
      : 0;

  const habitPts =
    masked.habit_pct !== null
      ? Math.min(Math.max(0, masked.habit_pct), LEADERBOARD_SCORING.maxHabitPct) *
        LEADERBOARD_SCORING.habitPctMultiplier
      : 0;

  const waterPts =
    masked.water_days !== null
      ? Math.min(Math.max(0, masked.water_days), LEADERBOARD_SCORING.maxWeeklyWaterDays) *
        LEADERBOARD_SCORING.waterDayPoints
      : 0;

  const loggingPts =
    masked.logging_days !== null
      ? Math.min(
          Math.max(0, masked.logging_days),
          LEADERBOARD_SCORING.maxWeeklyLoggingDays,
        ) * LEADERBOARD_SCORING.loggingDayPoints
      : 0;

  const homeMealPts =
    masked.home_meals !== null
      ? Math.min(Math.max(0, masked.home_meals), LEADERBOARD_SCORING.maxWeeklyHomeMeals) *
        LEADERBOARD_SCORING.homeMealPoints
      : 0;

  return Number((workoutPts + habitPts + waterPts + loggingPts + homeMealPts).toFixed(1));
}

export function getShareKeyForChallengeMetric(
  metric: ChallengeMetric,
): ShareSettingKey {
  switch (metric) {
    case 'workouts':
      return 'workouts';
    case 'water_days':
      return 'water';
    case 'habit_completion':
    case 'steps':
    case 'sleep_days':
      return 'habits';
    case 'logging_days':
      return 'calories';
    case 'home_meals':
      return 'home_cooking';
  }
}

export function getChallengeMetricLabel(metric: ChallengeMetric): {
  label: string;
  unitSingular: string;
  unitPlural: string;
  defaultTarget: number;
} {
  switch (metric) {
    case 'workouts':
      return {
        label: 'Workouts',
        unitSingular: 'workout',
        unitPlural: 'workouts',
        defaultTarget: 5,
      };
    case 'water_days':
      return {
        label: 'Water days',
        unitSingular: 'water day',
        unitPlural: 'water days',
        defaultTarget: 5,
      };
    case 'habit_completion':
      return {
        label: 'Habit check-ins',
        unitSingular: 'check-in',
        unitPlural: 'check-ins',
        defaultTarget: 14,
      };
    case 'home_meals':
      return {
        label: 'Home-cooked meals',
        unitSingular: 'home meal',
        unitPlural: 'home meals',
        defaultTarget: 10,
      };
    case 'logging_days':
      return {
        label: 'Logging days',
        unitSingular: 'logging day',
        unitPlural: 'logging days',
        defaultTarget: 5,
      };
    case 'steps':
      return {
        label: 'Steps',
        unitSingular: 'step',
        unitPlural: 'steps',
        defaultTarget: 50000,
      };
    case 'sleep_days':
      return {
        label: '7h+ sleep nights',
        unitSingular: 'night',
        unitPlural: 'nights',
        defaultTarget: 5,
      };
  }
}

export function formatRelativeTimeShort(
  isoTimestamp: string,
  now = new Date(),
): string {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return 'just now';
  const diffSec = Math.max(0, Math.floor((now.getTime() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  const diffWk = Math.floor(diffDay / 7);
  return `${diffWk}w ago`;
}

export function formatWeekCountdown(
  weekEndIso: string,
  now = new Date(),
): string {
  const [y, m, d] = weekEndIso.split('-').map(Number);
  if (!y || !m || !d) return 'Ends this week';
  const endUtc = Date.UTC(y, m - 1, d, 23, 59, 59);
  const diffMs = Math.max(0, endUtc - now.getTime());
  if (diffMs === 0) return 'Ended';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days === 0) return `Ends in ${hours}h`;
  return `Ends in ${days}d ${hours}h`;
}
