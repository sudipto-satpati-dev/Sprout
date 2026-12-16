import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database';

function loadDotEnvLocal(): Record<string, string> {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return {};

  const parsed: Record<string, string> = {};
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawValue = trimmed.slice(eqIndex + 1).trim();
    parsed[key] = rawValue.replace(/^['"]|['"]$/g, '');
  }
  return parsed;
}

function resolveTestEnv() {
  if (process.env.RUN_RLS_TESTS === 'true') {
    const loaded = loadDotEnvLocal();
    return {
      url: process.env.NEXT_PUBLIC_SUPABASE_URL || loaded.NEXT_PUBLIC_SUPABASE_URL || '',
      anonKey:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        loaded.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        '',
      serviceRoleKey:
        process.env.SUPABASE_SERVICE_ROLE_KEY || loaded.SUPABASE_SERVICE_ROLE_KEY || '',
    };
  }

  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  };
}

const env = resolveTestEnv();
const hasSupabaseEnv = Boolean(env.url && env.anonKey && env.serviceRoleKey);

describe.skipIf(!hasSupabaseEnv)('Phase 9 system tables & admin RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const password = 'SproutPhase9!123';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  const userAEmail = `phase9_rls_a_${suffix}@example.com`;
  const userBEmail = `phase9_rls_b_${suffix}@example.com`;

  beforeAll(async () => {
    if (!admin) return;
    const [resA, resB] = await Promise.all([
      admin.auth.admin.createUser({
        email: userAEmail,
        password,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: userBEmail,
        password,
        email_confirm: true,
      }),
    ]);

    if (resA.error || !resA.data.user) {
      throw new Error(`Failed to create user A: ${resA.error?.message}`);
    }
    if (resB.error || !resB.data.user) {
      throw new Error(`Failed to create user B: ${resB.error?.message}`);
    }

    userAId = resA.data.user.id;
    userBId = resB.data.user.id;
  }, 30000);

  afterAll(async () => {
    if (!admin) return;
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }, 30000);

  it('isolates notifications, reminders, push_subscriptions, weekly_reviews, and admin RPCs', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    await Promise.all([
      clientA.auth.signInWithPassword({ email: userAEmail, password }),
      clientB.auth.signInWithPassword({ email: userBEmail, password }),
    ]);

    // User A inserts own reminder, notification, push subscription, weekly review
    const { error: remErr } = await clientA.from('reminder_settings').insert({
      user_id: userAId,
      type: 'water',
      enabled: true,
      time_local: '08:00',
      days: [1, 2, 3, 4, 5],
    });
    expect(remErr).toBeNull();

    const { error: notifErr } = await clientA.from('notifications').insert({
      user_id: userAId,
      type: 'water',
      title: 'Private reminder for A',
      body: 'Hydrate',
    });
    expect(notifErr).toBeNull();

    const { error: pushErr } = await clientA.from('push_subscriptions').insert({
      user_id: userAId,
      endpoint: `https://push.example.com/${suffix}`,
      keys: { p256dh: 'key-a', auth: 'auth-a' },
    });
    expect(pushErr).toBeNull();

    const { error: revErr } = await clientA.from('weekly_reviews').insert({
      user_id: userAId,
      week_start: '2026-12-14',
      stats: { avg_kcal: 2000 },
    });
    expect(revErr).toBeNull();

    // User B cannot read any of User A's Phase 9 rows
    const [bRem, bNotif, bPush, bRev] = await Promise.all([
      clientB.from('reminder_settings').select('*').eq('user_id', userAId),
      clientB.from('notifications').select('*').eq('user_id', userAId),
      clientB.from('push_subscriptions').select('*').eq('user_id', userAId),
      clientB.from('weekly_reviews').select('*').eq('user_id', userAId),
    ]);

    expect(bRem.data ?? []).toHaveLength(0);
    expect(bNotif.data ?? []).toHaveLength(0);
    expect(bPush.data ?? []).toHaveLength(0);
    expect(bRev.data ?? []).toHaveLength(0);

    // Non-admin user B cannot invoke admin moderation RPCs
    const { error: adminRpcErr } = await clientB.rpc('admin_list_moderation_foods', {
      p_limit: 10,
    });
    expect(adminRpcErr).not.toBeNull();

    // User A can compute their own weekly review stats via RPC
    const { data: rpcStats, error: rpcErr } = await clientA.rpc(
      'get_weekly_review_stats',
      { p_week_start: '2026-12-14' },
    );
    expect(rpcErr).toBeNull();
    expect(rpcStats).toBeTruthy();
  }, 30000);
});
