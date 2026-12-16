import 'server-only';

import { REMINDER_PRESETS, type ReminderType } from '@/features/notifications/schemas';
import { createClient } from '@/lib/supabase/server';
import type { NotificationRow, ReminderSetting } from '@/types';

export interface HydratedReminderSetting {
  type: ReminderType;
  label: string;
  enabled: boolean;
  time_local: string;
  end_time_local: string | null;
  interval_minutes: number | null;
  days: number[];
}

function normalizeTimeHHMM(val: string | null | undefined, fallback: string): string {
  if (!val) return fallback;
  const match = val.match(/^(\d{2}:\d{2})/);
  return match?.[1] ?? fallback;
}

export function mergeReminderSettingsWithPresets(
  rows: ReminderSetting[],
): HydratedReminderSetting[] {
  const byType = new Map<string, ReminderSetting>();
  for (const row of rows) {
    byType.set(row.type, row);
  }

  return REMINDER_PRESETS.map((preset) => {
    const existing = byType.get(preset.type);
    if (!existing) {
      return {
        type: preset.type,
        label: preset.label,
        enabled: preset.defaultEnabled,
        time_local: preset.defaultTimeLocal,
        end_time_local: preset.defaultEndTimeLocal,
        interval_minutes: preset.defaultIntervalMinutes,
        days: [...preset.defaultDays],
      };
    }

    return {
      type: preset.type,
      label: preset.label,
      enabled: existing.enabled,
      time_local: normalizeTimeHHMM(existing.time_local, preset.defaultTimeLocal),
      end_time_local: existing.end_time_local
        ? normalizeTimeHHMM(
            existing.end_time_local,
            preset.defaultEndTimeLocal ?? '20:00',
          )
        : null,
      interval_minutes: existing.interval_minutes,
      days: existing.days.length > 0 ? existing.days : [...preset.defaultDays],
    };
  });
}

export async function getNotificationsServer(
  userId: string,
  limit = 60,
): Promise<NotificationRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return data ?? [];
}

export async function getUnreadNotificationsCountServer(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);

  return count ?? 0;
}

export async function getReminderSettingsServer(
  userId: string,
): Promise<HydratedReminderSetting[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('reminder_settings')
    .select('*')
    .eq('user_id', userId);

  return mergeReminderSettingsWithPresets(data ?? []);
}
