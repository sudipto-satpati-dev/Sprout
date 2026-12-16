import { NextResponse, type NextRequest } from 'next/server';
import {
  pushSubscriptionPayloadSchema,
  pushUnsubscribeSchema,
} from '@/features/notifications/schemas';
import { parseServerEnv } from '@/lib/env';
import { isWebPushConfigured } from '@/lib/push/web-push';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Please sign in first.' } },
      { status: 401 },
    );
  }

  const env = parseServerEnv();
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || env.VAPID_PUBLIC_KEY || null;

  const { count } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  return NextResponse.json({
    configured: isWebPushConfigured() && Boolean(publicKey),
    publicKey,
    subscriptionCount: count ?? 0,
  });
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } },
      { status: 400 },
    );
  }

  const parsed = pushSubscriptionPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message:
            parsed.error.issues[0]?.message ?? 'Invalid push subscription payload.',
          details: parsed.error.flatten(),
        },
      },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Please sign in first.' } },
      { status: 401 },
    );
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: user.id,
      endpoint: parsed.data.endpoint,
      keys: parsed.data.keys,
      user_agent: parsed.data.userAgent ?? null,
    },
    { onConflict: 'endpoint' },
  );

  if (error) {
    return NextResponse.json(
      { error: { code: 'SUBSCRIBE_FAILED', message: error.message } },
      { status: 500 },
    );
  }

  return NextResponse.json({ subscribed: true }, { status: 200 });
}

export async function DELETE(request: NextRequest) {
  let rawBody: unknown = {};
  try {
    const text = await request.text();
    rawBody = text.trim() ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } },
      { status: 400 },
    );
  }

  const parsed = pushUnsubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Invalid unsubscribe payload.' } },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Please sign in first.' } },
      { status: 401 },
    );
  }

  let query = supabase.from('push_subscriptions').delete().eq('user_id', user.id);
  if (parsed.data.endpoint) {
    query = query.eq('endpoint', parsed.data.endpoint);
  }

  const { error } = await query;
  if (error) {
    return NextResponse.json(
      { error: { code: 'UNSUBSCRIBE_FAILED', message: error.message } },
      { status: 500 },
    );
  }

  return NextResponse.json({ unsubscribed: true }, { status: 200 });
}
