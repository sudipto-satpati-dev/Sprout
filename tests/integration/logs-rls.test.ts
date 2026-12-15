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

describe.skipIf(!hasSupabaseEnv)('daily logs RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const userAPassword = 'SproutLogsPass!123';
  const userBPassword = 'SproutLogsPass!456';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  const userAEmail = `logs_rls_a_${suffix}@example.com`;
  const userBEmail = `logs_rls_b_${suffix}@example.com`;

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
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }, 30000);

  it('prevents User B from reading, mutating, or attaching items to User A logs', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientA.auth.signInWithPassword({
      email: userAEmail,
      password: userAPassword,
    });

    const mealLogId = crypto.randomUUID();
    const itemId = crypto.randomUUID();
    const waterId = crypto.randomUUID();
    const weightId = crypto.randomUUID();

    const { error: mealErr } = await clientA.from('meal_logs').insert({
      id: mealLogId,
      user_id: userAId,
      log_date: '2026-12-16',
      meal: 'breakfast',
      is_home_cooked: true,
    });
    expect(mealErr).toBeNull();

    const { error: itemErr } = await clientA.from('meal_log_items').insert({
      id: itemId,
      meal_log_id: mealLogId,
      user_id: userAId,
      name: 'Whole wheat roti',
      quantity: 2,
      unit: 'piece',
      grams: 80,
      kcal: 237.6,
      protein_g: 7.8,
      carbs_g: 44.6,
      fat_g: 3,
      fiber_g: 6.6,
      source: 'db',
    });
    expect(itemErr).toBeNull();

    const { error: waterErr } = await clientA.from('water_logs').insert({
      id: waterId,
      user_id: userAId,
      log_date: '2026-12-16',
      amount_ml: 250,
    });
    expect(waterErr).toBeNull();

    const { error: weightErr } = await clientA.from('weight_logs').insert({
      id: weightId,
      user_id: userAId,
      log_date: '2026-12-16',
      weight_kg: 74.2,
    });
    expect(weightErr).toBeNull();

    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientB.auth.signInWithPassword({
      email: userBEmail,
      password: userBPassword,
    });

    const [bMeals, bItems, bWater, bWeight, bDaily] = await Promise.all([
      clientB.from('meal_logs').select('*').eq('id', mealLogId),
      clientB.from('meal_log_items').select('*').eq('id', itemId),
      clientB.from('water_logs').select('*').eq('id', waterId),
      clientB.from('weight_logs').select('*').eq('id', weightId),
      clientB.from('daily_nutrition').select('*').eq('user_id', userAId),
    ]);

    expect(bMeals.data).toEqual([]);
    expect(bItems.data).toEqual([]);
    expect(bWater.data).toEqual([]);
    expect(bWeight.data).toEqual([]);
    expect(bDaily.data).toEqual([]);

    // User B cannot attach an item to User A's meal_log_id
    const { error: crossInsertErr } = await clientB.from('meal_log_items').insert({
      meal_log_id: mealLogId,
      user_id: userBId,
      name: 'Sneaky item',
      quantity: 1,
      unit: 'serving',
      grams: 100,
      kcal: 100,
    });
    expect(crossInsertErr).not.toBeNull();

    // User B cannot delete User A's water log
    await clientB.from('water_logs').delete().eq('id', waterId);
    const { data: stillThere } = await clientA
      .from('water_logs')
      .select('id')
      .eq('id', waterId);
    expect(stillThere).toHaveLength(1);
  }, 30000);
});
