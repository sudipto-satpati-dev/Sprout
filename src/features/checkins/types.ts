import type { DailyCheckin } from '@/types';

export interface CheckinsOverviewData {
  todayCheckin: DailyCheckin | null;
  history: DailyCheckin[];
}
