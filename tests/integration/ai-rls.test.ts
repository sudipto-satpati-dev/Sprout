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

describe.skipIf(!hasSupabaseEnv)('AI system tables RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const userAEmail = `ai_rls_a_${suffix}@example.com`;
  const userBEmail = `ai_rls_b_${suffix}@example.com`;
  const password = 'SproutAiPass!123';

  let userAId = '';
  let userBId = '';
  const cacheKey = `rls_test_key_${suffix}`;

  beforeAll(async () => {
    if (!admin) return;

    const { data: createdA, error: errA } = await admin.auth.admin.createUser({
      email: userAEmail,
      password,
      email_confirm: true,
    });
    if (errA || !createdA.user) throw new Error(errA?.message);
    userAId = createdA.user.id;

    const { data: createdB, error: errB } = await admin.auth.admin.createUser({
      email: userBEmail,
      password,
      email_confirm: true,
    });
    if (errB || !createdB.user) throw new Error(errB?.message);
    userBId = createdB.user.id;

    await admin.from('ai_usage').insert({
      user_id: userAId,
      feature: 'food_estimate',
      status: 'ok',
      latency_ms: 250,
    });

    await admin.from('ai_cache').upsert({
      key: cacheKey,
      feature: 'food_estimate',
      response: { items: [] },
    });
  }, 30000);

  afterAll(async () => {
    if (!admin) return;
    await admin.from('ai_cache').delete().eq('key', cacheKey);
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }, 30000);

  it('protects ai_usage and ai_cache from cross-user reads and client writes', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientA.auth.signInWithPassword({ email: userAEmail, password });

    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientB.auth.signInWithPassword({ email: userBEmail, password });

    // User A can read their own ai_usage
    const { data: ownUsage } = await clientA
      .from('ai_usage')
      .select('id, user_id')
      .eq('user_id', userAId);
    expect(ownUsage).toHaveLength(1);

    // User B cannot read User A's ai_usage
    const { data: crossUsage } = await clientB
      .from('ai_usage')
      .select('id')
      .eq('user_id', userAId);
    expect(crossUsage).toEqual([]);

    // Regular users cannot insert into ai_usage (prevent quota spoofing)
    const { error: insertUsageErr } = await clientA.from('ai_usage').insert({
      user_id: userAId,
      feature: 'food_estimate',
      status: 'ok',
    });
    expect(insertUsageErr).not.toBeNull();

    // Regular users cannot read or write ai_cache
    const { data: cacheRead } = await clientA
      .from('ai_cache')
      .select('key')
      .eq('key', cacheKey);
    expect(cacheRead).toEqual([]);

    const { error: cacheInsertErr } = await clientA.from('ai_cache').insert({
      key: `spoof_${suffix}`,
      feature: 'food_estimate',
      response: { items: [] },
    });
    expect(cacheInsertErr).not.toBeNull();
  }, 30000);
});
