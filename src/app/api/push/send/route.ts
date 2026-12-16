import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import type { ReminderType } from '@/features/notifications/schemas';
import { parseServerEnv } from '@/lib/env';
import {
  buildReminderNotificationContent,
  getUserLocalTimeSlot,
  isReminderDueNow,
} from '@/lib/push/schedule';
import { deliverUserNotification, isWebPushConfigured } from '@/lib/push/web-push';
import { createAdminClient } from '@/lib/supabase/admin';

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const { CRON_SECRET } = parseServerEnv();
  if (!CRON_SECRET) return false;

  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const headerToken = request.headers.get('x-cron-secret')?.trim() ?? null;
  const provided = bearerToken || headerToken;
  if (!provided) return false;

  const expectedBuf = Buffer.from(CRON_SECRET, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

async function runReminderCron() {
  const adminClient = createAdminClient();
  const now = new Date();

  const { data: settings, error: settingsError } = await adminClient
    .from('reminder_settings')
    .select(
      'user_id, type, enabled, time_local, end_time_local, interval_minutes, days, last_sent_slot',
    )
    .eq('enabled', true);

  if (settingsError) {
    return NextResponse.json(
      { error: { code: 'CRON_QUERY_FAILED', message: settingsError.message } },
      { status: 500 },
    );
  }

  if (!settings || settings.length === 0) {
    return NextResponse.json({
      checked: 0,
      due: 0,
      sent: 0,
      pushConfigured: isWebPushConfigured(),
    });
  }

  const userIds = Array.from(new Set(settings.map((s) => s.user_id)));
  const { data: profiles } = await adminClient
    .from('profiles')
    .select('id, timezone')
    .in('id', userIds);

  const tzByUser = new Map<string, string>();
  for (const p of profiles ?? []) {
    tzByUser.set(p.id, p.timezone || 'UTC');
  }

  let dueCount = 0;
  let sentCount = 0;

  for (const row of settings) {
    const tz = tzByUser.get(row.user_id) ?? 'UTC';
    const slot = getUserLocalTimeSlot(tz, now);
    const type = row.type as ReminderType;

    const isDue = isReminderDueNow(
      {
        type,
        enabled: row.enabled,
        time_local: row.time_local,
        end_time_local: row.end_time_local,
        interval_minutes: row.interval_minutes,
        days: row.days,
        last_sent_slot: row.last_sent_slot,
      },
      slot,
    );

    if (!isDue) continue;
    dueCount += 1;

    // For streak_risk, skip notifying if the user already logged a meal or habit today.
    if (type === 'streak_risk') {
      const [{ count: mealCount }, { count: habitCount }] = await Promise.all([
        adminClient
          .from('meal_logs')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', row.user_id)
          .eq('log_date', slot.dateIso),
        adminClient
          .from('habit_logs')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', row.user_id)
          .eq('log_date', slot.dateIso),
      ]);

      if ((mealCount ?? 0) > 0 || (habitCount ?? 0) > 0) {
        await adminClient
          .from('reminder_settings')
          .update({ last_sent_slot: slot.slotKey })
          .eq('user_id', row.user_id)
          .eq('type', row.type);
        continue;
      }
    }

    const content = buildReminderNotificationContent(type);
    await deliverUserNotification({
      adminClient,
      userId: row.user_id,
      type,
      title: content.title,
      body: content.body,
      url: content.url,
      data: { slot_key: slot.slotKey },
    });

    await adminClient
      .from('reminder_settings')
      .update({ last_sent_slot: slot.slotKey })
      .eq('user_id', row.user_id)
      .eq('type', row.type);

    sentCount += 1;
  }

  return NextResponse.json({
    checked: settings.length,
    due: dueCount,
    sent: sentCount,
    pushConfigured: isWebPushConfigured(),
  });
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid cron authorization.' } },
      { status: 401 },
    );
  }
  return runReminderCron();
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid cron authorization.' } },
      { status: 401 },
    );
  }
  return runReminderCron();
}
