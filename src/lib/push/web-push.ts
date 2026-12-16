import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { sendNotification, setVapidDetails } from 'web-push';
import { parseServerEnv } from '@/lib/env';
import type { Database, Json } from '@/types/database';

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface SendPushSummary {
  configured: boolean;
  attempted: number;
  delivered: number;
  removedStale: number;
}

function getVapidConfig() {
  const env = parseServerEnv();
  const publicKey = env.VAPID_PUBLIC_KEY || env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  const subject = env.VAPID_SUBJECT || 'mailto:hello@sprout.app';

  if (!publicKey || !privateKey) {
    return null;
  }

  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

export async function sendWebPushToUser(params: {
  adminClient: SupabaseClient<Database>;
  userId: string;
  payload: WebPushPayload;
}): Promise<SendPushSummary> {
  const vapid = getVapidConfig();
  if (!vapid) {
    return { configured: false, attempted: 0, delivered: 0, removedStale: 0 };
  }

  const { data: subscriptions, error } = await params.adminClient
    .from('push_subscriptions')
    .select('id, endpoint, keys')
    .eq('user_id', params.userId);

  if (error || !subscriptions || subscriptions.length === 0) {
    return { configured: true, attempted: 0, delivered: 0, removedStale: 0 };
  }

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  let delivered = 0;
  const staleIds: string[] = [];
  const encodedPayload = JSON.stringify({
    title: params.payload.title,
    body: params.payload.body,
    url: params.payload.url ?? '/today',
    tag: params.payload.tag ?? 'sprout-reminder',
  });

  await Promise.all(
    subscriptions.map(async (sub) => {
      const keys = sub.keys as { p256dh?: unknown; auth?: unknown } | null;
      if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
        staleIds.push(sub.id);
        return;
      }

      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: keys.p256dh,
              auth: keys.auth,
            },
          },
          encodedPayload,
          { TTL: 3600 },
        );
        delivered += 1;
      } catch (err) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : null;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        }
      }
    }),
  );

  if (staleIds.length > 0) {
    await params.adminClient
      .from('push_subscriptions')
      .delete()
      .in('id', staleIds);
  }

  return {
    configured: true,
    attempted: subscriptions.length,
    delivered,
    removedStale: staleIds.length,
  };
}

export async function deliverUserNotification(params: {
  adminClient: SupabaseClient<Database>;
  userId: string;
  type: string;
  title: string;
  body: string;
  url?: string;
  data?: Record<string, Json>;
}): Promise<SendPushSummary> {
  const payloadData: Record<string, Json> = {
    ...(params.data ?? {}),
    href: params.url ?? '/today',
  };

  await params.adminClient.from('notifications').insert({
    user_id: params.userId,
    type: params.type,
    title: params.title,
    body: params.body,
    data: payloadData,
  });

  return sendWebPushToUser({
    adminClient: params.adminClient,
    userId: params.userId,
    payload: {
      title: params.title,
      body: params.body,
      url: params.url,
      tag: `sprout-${params.type}`,
    },
  });
}
