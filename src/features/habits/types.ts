import type {
  HabitStreakSummary,
  HabitSchedule,
} from '@/lib/nutrition';
import type { DailyCheckin, Habit, HabitLog } from '@/types';

export interface HabitsOverviewData {
  habits: Habit[];
  logs: HabitLog[];
  protectedDates: string[];
  todayCheckin: DailyCheckin | null;
}

export interface HabitCardView {
  habit: Habit;
  schedule: HabitSchedule;
  streak: HabitStreakSummary;
  selectedLog: HabitLog | null;
  weekDots: {
    date: string;
    status: 'done' | 'protected' | 'partial' | 'pending';
  }[];
}
