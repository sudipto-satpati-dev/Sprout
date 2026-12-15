import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USERNAME_REGEX } from '@/lib/nutrition';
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

describe.skipIf(!hasSupabaseEnv)('profiles RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const userAPassword = 'SproutTestPass!123';
  const userBPassword = 'SproutTestPass!456';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  let userAUsername = '';
  const userAEmail = `rls_a_${suffix}@example.com`;
  const userBEmail = `rls_b_${suffix}@example.com`;

  beforeAll(async () => {
    if (!admin) return;

    const { data: createdA, error: errA } = await admin.auth.admin.createUser({
      email: userAEmail,
      password: userAPassword,
      email_confirm: true,
      user_metadata: { display_name: 'Alice Test' },
    });
    if (errA || !createdA.user) {
      throw new Error(`Failed to create test user A: ${errA?.message}`);
    }
    userAId = createdA.user.id;

    const { data: createdB, error: errB } = await admin.auth.admin.createUser({
      email: userBEmail,
      password: userBPassword,
      email_confirm: true,
      user_metadata: { display_name: 'Bob Test' },
    });
    if (errB || !createdB.user) {
      throw new Error(`Failed to create test user B: ${errB?.message}`);
    }
    userBId = createdB.user.id;

    const { data: profileA, error: profErrA } = await admin
      .from('profiles')
      .update({
        calorie_target: 1850,
        birth_date: '1992-04-10',
        start_weight_kg: 64.5,
      })
      .eq('id', userAId)
      .select('username')
      .single();

    if (profErrA || !profileA) {
      throw new Error(`Profile trigger missing for user A: ${profErrA?.message}`);
    }
    userAUsername = profileA.username;
  }, 30000);

  afterAll(async () => {
    if (!admin) return;
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }, 30000);

  it('auto-created valid temporary usernames via the auth.users trigger', () => {
    expect(USERNAME_REGEX.test(userAUsername)).toBe(true);
  });

  it('prevents user B from reading or updating user A profile while allowing public_profiles lookup', async () => {
    const userBClient = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: signInErr } = await userBClient.auth.signInWithPassword({
      email: userBEmail,
      password: userBPassword,
    });
    expect(signInErr).toBeNull();

    // User B cannot read user A's private profiles row
    const { data: readOther, error: readOtherErr } = await userBClient
      .from('profiles')
      .select('*')
      .eq('id', userAId);
    expect(readOtherErr).toBeNull();
    expect(readOther).toEqual([]);

    // User B cannot update user A's profile row
    const { data: updatedOther } = await userBClient
      .from('profiles')
      .update({ display_name: 'Hacked' })
      .eq('id', userAId)
      .select();
    expect(updatedOther).toEqual([]);

    // Verify user A's display_name remained intact
    if (!admin) throw new Error('Admin client missing');
    const { data: verifyA } = await admin
      .from('profiles')
      .select('display_name')
      .eq('id', userAId)
      .single();
    expect(verifyA?.display_name).toBe('Alice Test');

    // User B cannot escalate their own role
    const { error: roleErr } = await userBClient
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', userBId);
    expect(roleErr).not.toBeNull();

    // User B CAN look up user A via public_profiles, exposing ONLY the 4 public columns
    const { data: publicLookup, error: publicErr } = await userBClient
      .from('public_profiles')
      .select('*')
      .eq('id', userAId)
      .single();
    expect(publicErr).toBeNull();
    expect(publicLookup).not.toBeNull();
    expect(Object.keys(publicLookup ?? {}).sort()).toEqual([
      'avatar_url',
      'display_name',
      'id',
      'username',
    ]);
    expect(publicLookup?.username).toBe(userAUsername);
    expect(publicLookup?.display_name).toBe('Alice Test');
  }, 30000);

  it('denies anon access to public_profiles and exposes boolean-only username availability RPC', async () => {
    const anonClient = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: anonViewErr } = await anonClient
      .from('public_profiles')
      .select('id, username')
      .limit(1);
    expect(anonViewErr).not.toBeNull();

    const { data: takenCheck, error: rpcTakenErr } = await anonClient.rpc(
      'is_username_available',
      { p_username: userAUsername },
    );
    expect(rpcTakenErr).toBeNull();
    expect(takenCheck).toBe(false);

    const { data: freeCheck, error: rpcFreeErr } = await anonClient.rpc(
      'is_username_available',
      { p_username: `free_${suffix.slice(-8)}` },
    );
    expect(rpcFreeErr).toBeNull();
    expect(freeCheck).toBe(true);
  }, 30000);
});
