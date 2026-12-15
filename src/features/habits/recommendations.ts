import type { HabitFormInput } from '@/features/habits/schemas';
import type { Goal } from '@/lib/nutrition';

export type HabitSuggestionCategory = 'goal' | 'healthy' | 'community';

export interface HabitRecommendation {
  id: string;
  category: HabitSuggestionCategory;
  subtitle: string;
  badgeText: string;
  template: HabitFormInput;
}

const GOAL_RECOMMENDATIONS: Record<Goal, HabitRecommendation[]> = {
  lose: [
    {
      id: 'goal-lose-steps',
      category: 'goal',
      subtitle: 'Gentle daily movement boosts energy burn without extra fatigue.',
      badgeText: 'For fat loss',
      template: {
        name: 'Walk 8,000 steps',
        icon: 'footprints',
        color: 'green',
        kind: 'numeric',
        targetValue: 8000,
        unit: 'steps',
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-lose-protein',
      category: 'goal',
      subtitle: 'Helps keep you full and preserves lean muscle in a deficit.',
      badgeText: 'For fat loss',
      template: {
        name: 'Protein at every meal',
        icon: 'flame',
        color: 'indigo',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-lose-sugary',
      category: 'goal',
      subtitle: 'Swap sweetened drinks for water, sparkling water, or unsweetened tea.',
      badgeText: 'For fat loss',
      template: {
        name: 'No sugary drinks',
        icon: 'droplets',
        color: 'sky',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-lose-homecook',
      category: 'goal',
      subtitle: 'Home-cooked meals make portions and ingredients effortless to track.',
      badgeText: 'For fat loss',
      template: {
        name: 'Cook 1 meal at home',
        icon: 'leaf',
        color: 'teal',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
  ],
  gain: [
    {
      id: 'goal-gain-protein',
      category: 'goal',
      subtitle: 'Consistent daily protein supports muscle repair and growth.',
      badgeText: 'For muscle gain',
      template: {
        name: 'Hit daily protein target',
        icon: 'flame',
        color: 'indigo',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-gain-lift',
      category: 'goal',
      subtitle: 'Progressive resistance sessions across the week.',
      badgeText: 'For muscle gain',
      template: {
        name: 'Strength train 4x / week',
        icon: 'dumbbell',
        color: 'green',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'weekly_count', count: 4 },
        reminderTime: null,
      },
    },
    {
      id: 'goal-gain-sleep',
      category: 'goal',
      subtitle: 'Deep sleep drives recovery and strength progression.',
      badgeText: 'For muscle gain',
      template: {
        name: 'Sleep 8 hours',
        icon: 'moon',
        color: 'amber',
        kind: 'numeric',
        targetValue: 8,
        unit: 'hrs',
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-gain-recovery',
      category: 'goal',
      subtitle: 'Pair carbs and protein after training days.',
      badgeText: 'For muscle gain',
      template: {
        name: 'Post-workout fuel',
        icon: 'heart',
        color: 'coral',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'weekdays', days: [1, 3, 5] },
        reminderTime: null,
      },
    },
  ],
  maintain: [
    {
      id: 'goal-maint-steps',
      category: 'goal',
      subtitle: 'Keeps daily energy steady and supports cardiovascular health.',
      badgeText: 'For balance',
      template: {
        name: 'Walk 8,000 steps',
        icon: 'footprints',
        color: 'green',
        kind: 'numeric',
        targetValue: 8000,
        unit: 'steps',
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-maint-veggies',
      category: 'goal',
      subtitle: 'Adds fiber, micronutrients, and color to your meals.',
      badgeText: 'For balance',
      template: {
        name: 'Eat 3 servings of veggies',
        icon: 'leaf',
        color: 'teal',
        kind: 'numeric',
        targetValue: 3,
        unit: 'servings',
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
    {
      id: 'goal-maint-move',
      category: 'goal',
      subtitle: 'Flexible weekly rhythm — any 3 active sessions count.',
      badgeText: 'For balance',
      template: {
        name: 'Move 3x this week',
        icon: 'dumbbell',
        color: 'indigo',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'weekly_count', count: 3 },
        reminderTime: null,
      },
    },
    {
      id: 'goal-maint-mindful',
      category: 'goal',
      subtitle: 'Enjoy one meal slowly without scrolling.',
      badgeText: 'For balance',
      template: {
        name: 'Screen-free dinner',
        icon: 'heart',
        color: 'amber',
        kind: 'boolean',
        targetValue: null,
        unit: null,
        schedule: { type: 'daily' },
        reminderTime: null,
      },
    },
  ],
};

export const HEALTHY_FOUNDATION_RECOMMENDATIONS: HabitRecommendation[] = [
  {
    id: 'healthy-water',
    category: 'healthy',
    subtitle: 'Steady hydration supports focus, digestion, and energy.',
    badgeText: 'Daily health',
    template: {
      name: 'Drink 2.5 L water',
      icon: 'droplets',
      color: 'sky',
      kind: 'numeric',
      targetValue: 2500,
      unit: 'ml',
      schedule: { type: 'daily' },
      reminderTime: null,
    },
  },
  {
    id: 'healthy-sunlight',
    category: 'healthy',
    subtitle: 'Natural light early in the day anchors your sleep rhythm.',
    badgeText: 'Daily health',
    template: {
      name: 'Morning sunlight (10 min)',
      icon: 'sun',
      color: 'amber',
      kind: 'boolean',
      targetValue: null,
      unit: null,
      schedule: { type: 'daily' },
      reminderTime: null,
    },
  },
  {
    id: 'healthy-stretch',
    category: 'healthy',
    subtitle: 'Eases desk stiffness and keeps joints feeling good.',
    badgeText: 'Daily health',
    template: {
      name: 'Stretch 10 min',
      icon: 'leaf',
      color: 'green',
      kind: 'boolean',
      targetValue: null,
      unit: null,
      schedule: { type: 'daily' },
      reminderTime: null,
    },
  },
  {
    id: 'healthy-bedtime',
    category: 'healthy',
    subtitle: 'A consistent wind-down makes 7–8 hours of sleep easier.',
    badgeText: 'Daily health',
    template: {
      name: 'In bed by 11 pm',
      icon: 'moon',
      color: 'indigo',
      kind: 'boolean',
      targetValue: null,
      unit: null,
      schedule: { type: 'daily' },
      reminderTime: '22:30',
    },
  },
  {
    id: 'healthy-read',
    category: 'healthy',
    subtitle: 'A calm screen-free wind-down for your mind.',
    badgeText: 'Daily health',
    template: {
      name: 'Read 15 pages',
      icon: 'book',
      color: 'teal',
      kind: 'numeric',
      targetValue: 15,
      unit: 'pages',
      schedule: { type: 'daily' },
      reminderTime: null,
    },
  },
];

export const COMMUNITY_FAVORITE_RECOMMENDATIONS: HabitRecommendation[] = [
  {
    id: 'comm-10k-steps',
    category: 'community',
    subtitle: 'Popular movement benchmark across Sprout walking challenges.',
    badgeText: 'Community favorite',
    template: {
      name: 'Walk 10,000 steps',
      icon: 'footprints',
      color: 'green',
      kind: 'numeric',
      targetValue: 10000,
      unit: 'steps',
      schedule: { type: 'daily' },
      reminderTime: null,
    },
  },
  {
    id: 'comm-cook-5x',
    category: 'community',
    subtitle: 'Cook at home 5 days a week to save money and eat fresher.',
    badgeText: 'Community favorite',
    template: {
      name: 'Cook at home 5x / week',
      icon: 'leaf',
      color: 'teal',
      kind: 'boolean',
      targetValue: null,
      unit: null,
      schedule: { type: 'weekly_count', count: 5 },
      reminderTime: null,
    },
  },
  {
    id: 'comm-3-workouts',
    category: 'community',
    subtitle: 'A realistic, sustainable gym cadence that builds long streaks.',
    badgeText: 'Community favorite',
    template: {
      name: '3 workouts this week',
      icon: 'dumbbell',
      color: 'coral',
      kind: 'boolean',
      targetValue: null,
      unit: null,
      schedule: { type: 'weekly_count', count: 3 },
      reminderTime: null,
    },
  },
  {
    id: 'comm-no-late-snack',
    category: 'community',
    subtitle: 'Wrap up eating 2 hours before bed for lighter sleep.',
    badgeText: 'Community favorite',
    template: {
      name: 'No late-night snacks',
      icon: 'moon',
      color: 'indigo',
      kind: 'boolean',
      targetValue: null,
      unit: null,
      schedule: { type: 'daily' },
      reminderTime: null,
    },
  },
];

export function normalizeHabitNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getGoalLabel(goal: Goal | null | undefined): string {
  if (goal === 'lose') return 'Weight loss';
  if (goal === 'gain') return 'Muscle gain';
  return 'Balanced maintenance';
}

export function getHabitRecommendations(goal: Goal | null | undefined): {
  forGoal: HabitRecommendation[];
  healthy: HabitRecommendation[];
  community: HabitRecommendation[];
} {
  const effectiveGoal: Goal =
    goal === 'lose' || goal === 'gain' || goal === 'maintain' ? goal : 'maintain';
  return {
    forGoal: GOAL_RECOMMENDATIONS[effectiveGoal],
    healthy: HEALTHY_FOUNDATION_RECOMMENDATIONS,
    community: COMMUNITY_FAVORITE_RECOMMENDATIONS,
  };
}
