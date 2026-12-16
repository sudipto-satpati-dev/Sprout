import type { ReminderType } from '@/features/notifications/schemas';
import { getUserLocalDate } from '@/lib/nutrition';

export interface LocalTimeSlot {
  dateIso: string;
  isoWeekday: number; // 1 (Mon) .. 7 (Sun)
  hour: number;
  minute: number;
  minutesSinceMidnight: number;
  slotKey: string;
}

export interface EvaluableReminderSetting {
  type: ReminderType;
  enabled: boolean;
  time_local: string;
  end_time_local: string | null;
  interval_minutes: number | null;
  days: number[];
  last_sent_slot: string | null;
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match?.[1] || !match[2]) return null;
  const hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

export function formatMinutes12h(timeStr: string): string {
  const total = parseTimeToMinutes(timeStr);
  if (total === null) return timeStr;
  const hours24 = Math.floor(total / 60);
  const mins = total % 60;
  const suffix = hours24 >= 12 ? 'pm' : 'am';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

/**
 * Resolves the user's current local date, ISO weekday (1=Mon..7=Sun), time of day,
 * and 15-minute cron slot key (`YYYY-MM-DDTHH:MM`) in `timezone`.
 */
export function getUserLocalTimeSlot(
  timezone?: string | null,
  now = new Date(),
): LocalTimeSlot {
  const dateIso = getUserLocalDate(timezone, now);

  let tz = 'UTC';
  if (timezone?.trim()) {
    try {
      Intl.DateTimeFormat('en-US', { timeZone: timezone.trim() }).format(now);
      tz = timezone.trim();
    } catch {
      tz = 'UTC';
    }
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const weekdayText = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const rawHour = Number.parseInt(
    parts.find((p) => p.type === 'hour')?.value ?? '0',
    10,
  );
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number.parseInt(
    parts.find((p) => p.type === 'minute')?.value ?? '0',
    10,
  );
  const isoWeekday = WEEKDAY_MAP[weekdayText] ?? 1;
  const bucketMinute = Math.floor(minute / 15) * 15;
  const slotKey = `${dateIso}T${String(hour).padStart(2, '0')}:${String(bucketMinute).padStart(2, '0')}`;

  return {
    dateIso,
    isoWeekday,
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
    slotKey,
  };
}

/**
 * Returns true if the reminder is due in the current 15-minute cron slot
 * and has not already been sent in this slot.
 */
export function isReminderDueNow(
  setting: EvaluableReminderSetting,
  slot: LocalTimeSlot,
  slotWindowMinutes = 15,
): boolean {
  if (!setting.enabled) return false;
  if (!setting.days.includes(slot.isoWeekday)) return false;
  if (setting.last_sent_slot === slot.slotKey) return false;

  const startMinutes = parseTimeToMinutes(setting.time_local);
  if (startMinutes === null) return false;

  if (setting.type === 'water' && setting.interval_minutes && setting.end_time_local) {
    const endMinutes = parseTimeToMinutes(setting.end_time_local);
    if (endMinutes !== null && endMinutes >= startMinutes) {
      if (
        slot.minutesSinceMidnight < startMinutes ||
        slot.minutesSinceMidnight > endMinutes
      ) {
        return false;
      }
      const elapsed = slot.minutesSinceMidnight - startMinutes;
      const mod = elapsed % setting.interval_minutes;
      return mod >= 0 && mod < slotWindowMinutes;
    }
  }

  const diff = slot.minutesSinceMidnight - startMinutes;
  return diff >= 0 && diff < slotWindowMinutes;
}

export interface ReminderNotificationContent {
  title: string;
  body: string;
  url: string;
}

export function buildReminderNotificationContent(
  type: ReminderType,
): ReminderNotificationContent {
  switch (type) {
    case 'water':
      return {
        title: 'Time to drink water',
        body: 'Take a quick sip to stay on pace with your hydration goal today.',
        url: '/water',
      };
    case 'breakfast':
      return {
        title: 'Log your breakfast',
        body: 'Capture your morning meal in seconds to kick off the day.',
        url: '/food/add?meal=breakfast',
      };
    case 'lunch':
      return {
        title: 'Midday meal check-in',
        body: 'Log lunch or check what you can cook with what is in your pantry.',
        url: '/food/add?meal=lunch',
      };
    case 'dinner':
      return {
        title: 'Dinner time',
        body: 'Log dinner or pick a quick home-cooked recipe for tonight.',
        url: '/food/add?meal=dinner',
      };
    case 'gym':
      return {
        title: 'Workout reminder',
        body: 'Ready to move? Start a workout or log your session in a few taps.',
        url: '/workouts',
      };
    case 'weigh_in':
      return {
        title: 'Morning weigh-in',
        body: 'Step on the scale and watch your smoothed trend over time.',
        url: '/body',
      };
    case 'bedtime':
      return {
        title: 'Wind down for sleep',
        body: 'Log your check-in and aim for restful sleep tonight.',
        url: '/today',
      };
    case 'streak_risk':
      return {
        title: 'Keep your streak going',
        body: 'Check off a habit, log a meal, or take a protected rest day before midnight.',
        url: '/habits',
      };
  }
}
