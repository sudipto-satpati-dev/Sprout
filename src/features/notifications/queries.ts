'use client';

import {
  reminderSettingUpdateSchema,
  type ReminderSettingInput,
} from '@/features/notifications/schemas';
import { createClient } from '@/lib/supabase/client';
import type { NotificationRow } from '@/types';

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  list: (userId: string) => ['notifications', 'list', userId] as const,
  unreadCount: (userId: string) => ['notifications', 'unreadCount', userId] as const,
  reminders: (userId: string) => ['notifications', 'reminders', userId] as const,
};

export async function getNotificationsClient(
  userId: string,
  limit = 60,
): Promise<NotificationRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}

export async function getUnreadNotificationsCountClient(userId: string): Promise<number> {
  const supabase = createClient();
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);

  if (error) return 0;
  return count ?? 0;
}

export async function markNotificationReadClient(
  userId: string,
  notificationId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .is('read_at', null);

  if (error) throw error;
}

export async function markAllNotificationsReadClient(userId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);

  if (error) throw error;
}

export async function upsertReminderSettingClient(
  userId: string,
  input: ReminderSettingInput,
): Promise<void> {
  const parsed = reminderSettingUpdateSchema.parse(input);
  const supabase = createClient();

  const { error } = await supabase.from('reminder_settings').upsert(
    {
      user_id: userId,
      type: parsed.type,
      enabled: parsed.enabled,
      time_local: parsed.time_local,
      end_time_local: parsed.end_time_local,
      interval_minutes: parsed.interval_minutes,
      days: parsed.days,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,type' },
  );

  if (error) throw error;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushStatusResponse {
  configured: boolean;
  publicKey: string | null;
  subscriptionCount: number;
}

export async function fetchPushStatusClient(): Promise<PushStatusResponse> {
  const res = await fetch('/api/push/subscribe', { method: 'GET' });
  if (!res.ok) {
    return { configured: false, publicKey: null, subscriptionCount: 0 };
  }
  return (await res.json()) as PushStatusResponse;
}

export async function enableBrowserPushClient(
  vapidPublicKey: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return {
      ok: false,
      message:
        'Web Push is not supported in this browser. Your in-app inbox still works.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser settings. Enable them to receive push alerts.'
          : 'Notification permission was dismissed.',
    };
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) {
    return { ok: false, message: 'Could not read push subscription keys.' };
  }

  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh, auth },
      userAgent: navigator.userAgent.slice(0, 280),
    }),
  });

  if (!res.ok) {
    return { ok: false, message: 'Could not save push subscription on server.' };
  }

  return { ok: true };
}
