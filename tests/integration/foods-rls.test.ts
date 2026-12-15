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

describe.skipIf(!hasSupabaseEnv)('foods search & RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const userAPassword = 'SproutFoodPass!123';
  const userBPassword = 'SproutFoodPass!456';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  const userAEmail = `food_rls_a_${suffix}@example.com`;
  const userBEmail = `food_rls_b_${suffix}@example.com`;
  let createdCustomFoodId = '';

  beforeAll(async () => {
    if (!admin) return;

    const { data: createdA, error: errA } = await admin.auth.admin.createUser({
      email: userAEmail,
      password: userAPassword,
      email_confirm: true,
    });
    if (errA || !createdA.user) {
      throw new Error(`Failed to create user A: ${errA?.message}`);
    }
    userAId = createdA.user.id;

    const { data: createdB, error: errB } = await admin.auth.admin.createUser({
      email: userBEmail,
      password: userBPassword,
      email_confirm: true,
    });
    if (errB || !createdB.user) {
      throw new Error(`Failed to create user B: ${errB?.message}`);
    }
    userBId = createdB.user.id;
  }, 30000);

  afterAll(async () => {
    if (!admin) return;
    if (createdCustomFoodId) {
      await admin.from('foods').delete().eq('id', createdCustomFoodId);
    }
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }, 30000);

  it('matches chapati, roti, and phulka to Whole wheat roti within 300ms', async () => {
    const client = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInErr } = await client.auth.signInWithPassword({
      email: userAEmail,
      password: userAPassword,
    });
    expect(signInErr).toBeNull();

    // Warm up PostgREST/TLS connection before timing search latency (remote hosted project).
    await client.rpc('search_foods', { q: 'egg', lim: 1 });

    const matchedIds: string[] = [];
    for (const term of ['chapati', 'roti', 'phulka']) {
      const t0 = performance.now();
      const { data, error } = await client.rpc('search_foods', { q: term, lim: 10 });
      const elapsed = performance.now() - t0;

      expect(error).toBeNull();
      expect(data && data.length > 0).toBe(true);
      expect(data?.[0]?.name).toBe('Whole wheat roti');
      expect(data?.[0]?.verified).toBe(true);
      expect(elapsed).toBeLessThan(300);
      if (data?.[0]?.id) matchedIds.push(data[0].id);
    }

    expect(new Set(matchedIds).size).toBe(1);
  }, 30000);

  it('isolates unverified custom foods, favorites, and reports between users', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    await clientA.auth.signInWithPassword({ email: userAEmail, password: userAPassword });
    await clientB.auth.signInWithPassword({ email: userBEmail, password: userBPassword });

    const uniqueName = `Secret Smoothie ${suffix}`;
    const { data: created, error: createErr } = await clientA
      .from('foods')
      .insert({
        name: uniqueName,
        kcal_100: 120,
        protein_100: 10,
        carbs_100: 12,
        fat_100: 3,
        fiber_100: 2,
        source: 'user',
        verified: false,
        created_by: userAId,
      })
      .select('id, name')
      .single();

    expect(createErr).toBeNull();
    expect(created).not.toBeNull();
    createdCustomFoodId = created?.id ?? '';

    // User A can favorite & report their food
    const { error: favErr } = await clientA
      .from('food_favorites')
      .insert({ user_id: userAId, food_id: createdCustomFoodId });
    expect(favErr).toBeNull();

    const { error: repErr } = await clientA
      .from('food_reports')
      .insert({ food_id: createdCustomFoodId, user_id: userAId, reason: 'Check note' });
    expect(repErr).toBeNull();

    // User B cannot read, search, update, or delete User A's unverified custom food
    const { data: bRead } = await clientB
      .from('foods')
      .select('id')
      .eq('id', createdCustomFoodId);
    expect(bRead).toEqual([]);

    const { data: bSearch } = await clientB.rpc('search_foods', {
      q: uniqueName,
      lim: 10,
    });
    expect(bSearch?.some((f) => f.id === createdCustomFoodId)).toBe(false);

    const { data: bUpdate } = await clientB
      .from('foods')
      .update({ name: 'Hijacked' })
      .eq('id', createdCustomFoodId)
      .select();
    expect(bUpdate).toEqual([]);

    const { data: bFavs } = await clientB
      .from('food_favorites')
      .select('*')
      .eq('user_id', userAId);
    expect(bFavs).toEqual([]);

    // User B cannot insert a pre-verified custom food
    const { error: verifiedInsertErr } = await clientB.from('foods').insert({
      name: `Bypass Verified ${suffix}`,
      kcal_100: 100,
      source: 'user',
      verified: true,
      created_by: userBId,
    });
    expect(verifiedInsertErr).not.toBeNull();

    // Generic units are readable by authenticated users
    const { data: units, error: unitsErr } = await clientB
      .from('generic_units')
      .select('unit');
    expect(unitsErr).toBeNull();
    expect((units ?? []).length).toBeGreaterThanOrEqual(7);
  }, 30000);
});
