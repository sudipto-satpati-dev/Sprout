import {
  BookOpen,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Leaf,
  Moon,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type { HabitColorName, HabitIconName } from '@/features/habits/schemas';

export const HABIT_ICON_MAP: Record<HabitIconName, LucideIcon> = {
  check: Check,
  droplets: Droplets,
  footprints: Footprints,
  moon: Moon,
  heart: Heart,
  dumbbell: Dumbbell,
  leaf: Leaf,
  sun: Sun,
  book: BookOpen,
  flame: Flame,
};

export const HABIT_COLOR_STYLES: Record<
  HabitColorName,
  { bg: string; text: string; dot: string; solid: string }
> = {
  green: {
    bg: 'bg-primary-soft',
    text: 'text-brand-text',
    dot: 'bg-emerald',
    solid: 'bg-emerald text-[#043927]',
  },
  sky: {
    bg: 'bg-sky-soft',
    text: 'text-sky-700 dark:text-sky',
    dot: 'bg-sky',
    solid: 'bg-sky text-slate-950',
  },
  indigo: {
    bg: 'bg-indigo-500/15',
    text: 'text-indigo-700 dark:text-indigo-300',
    dot: 'bg-macro-protein',
    solid: 'bg-macro-protein text-white',
  },
  amber: {
    bg: 'bg-amber-500/15',
    text: 'text-amber-700 dark:text-amber-300',
    dot: 'bg-macro-carbs',
    solid: 'bg-macro-carbs text-slate-950',
  },
  coral: {
    bg: 'bg-rose-500/15',
    text: 'text-rose-700 dark:text-rose-300',
    dot: 'bg-coral',
    solid: 'bg-coral text-slate-950',
  },
  teal: {
    bg: 'bg-teal-500/15',
    text: 'text-teal-700 dark:text-teal-300',
    dot: 'bg-macro-fiber',
    solid: 'bg-macro-fiber text-slate-950',
  },
};

export function resolveHabitColor(color: string) {
  if (color in HABIT_COLOR_STYLES) {
    return HABIT_COLOR_STYLES[color as HabitColorName];
  }
  return HABIT_COLOR_STYLES.green;
}

export function resolveHabitIcon(icon: string): LucideIcon {
  if (icon in HABIT_ICON_MAP) {
    return HABIT_ICON_MAP[icon as HabitIconName];
  }
  return Check;
}
