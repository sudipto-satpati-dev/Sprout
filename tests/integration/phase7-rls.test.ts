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

describe.skipIf(!hasSupabaseEnv)('Phase 7 cooking RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const userAPassword = 'SproutPhase7!123';
  const userBPassword = 'SproutPhase7!456';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  const userAEmail = `phase7_rls_a_${suffix}@example.com`;
  const userBEmail = `phase7_rls_b_${suffix}@example.com`;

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

  it('isolates pantry_items, private recipes, favorites, cooks, and shopping_items between users', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientA.auth.signInWithPassword({
      email: userAEmail,
      password: userAPassword,
    });

    const pantryId = crypto.randomUUID();
    const privateRecipeId = crypto.randomUUID();
    const cookId = crypto.randomUUID();
    const shoppingId = crypto.randomUUID();

    // User A can read global curated recipes
    const { data: curatedRows } = await clientA
      .from('recipes')
      .select('id')
      .is('user_id', null)
      .eq('source', 'curated')
      .limit(1);
    expect((curatedRows ?? []).length).toBeGreaterThan(0);

    // User A inserts own pantry item, private recipe, favorite, cook log, and shopping item
    const { error: pantryErr } = await clientA.from('pantry_items').insert({
      id: pantryId,
      user_id: userAId,
      name: 'Paneer',
      quantity: 200,
      unit: 'g',
      grams: 200,
      is_staple: false,
    });
    expect(pantryErr).toBeNull();

    const { error: recipeErr } = await clientA.from('recipes').insert({
      id: privateRecipeId,
      user_id: userAId,
      title: 'Secret Family Dal',
      servings: 2,
      ingredients: [{ name: 'Toor dal', quantity: 100, unit: 'g', grams: 100 }],
      steps: [{ n: 1, text: 'Cook until tender.' }],
      source: 'user',
      is_public: false,
    });
    expect(recipeErr).toBeNull();

    const { error: favErr } = await clientA.from('recipe_favorites').insert({
      user_id: userAId,
      recipe_id: privateRecipeId,
    });
    expect(favErr).toBeNull();

    const { error: cookErr } = await clientA.from('recipe_cooks').insert({
      id: cookId,
      user_id: userAId,
      recipe_id: privateRecipeId,
      cooked_on: '2026-12-16',
      servings: 1,
      rating: 5,
    });
    expect(cookErr).toBeNull();

    const { error: shopErr } = await clientA.from('shopping_items').insert({
      id: shoppingId,
      user_id: userAId,
      name: 'Fresh coriander',
      quantity: 1,
      unit: 'bunch',
      recipe_id: privateRecipeId,
    });
    expect(shopErr).toBeNull();

    // User B cannot read or mutate User A's private cooking records
    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientB.auth.signInWithPassword({
      email: userBEmail,
      password: userBPassword,
    });

    const { data: bPantry } = await clientB
      .from('pantry_items')
      .select('*')
      .eq('id', pantryId);
    expect(bPantry).toEqual([]);

    const { data: bRecipe } = await clientB
      .from('recipes')
      .select('*')
      .eq('id', privateRecipeId);
    expect(bRecipe).toEqual([]);

    const { data: bShopping } = await clientB
      .from('shopping_items')
      .select('*')
      .eq('id', shoppingId);
    expect(bShopping).toEqual([]);

    const { data: bCooks } = await clientB
      .from('recipe_cooks')
      .select('*')
      .eq('id', cookId);
    expect(bCooks).toEqual([]);

    // User B cannot favorite User A's private recipe
    const { error: bFavErr } = await clientB.from('recipe_favorites').insert({
      user_id: userBId,
      recipe_id: privateRecipeId,
    });
    expect(bFavErr).not.toBeNull();

    // User B cannot forge a curated global recipe
    const { error: bCuratedErr } = await clientB.from('recipes').insert({
      user_id: null,
      title: 'Forged Curated Recipe',
      source: 'curated',
    });
    expect(bCuratedErr).not.toBeNull();

    // User A cannot self-approve their own recipe into the public verified library
    const { error: selfApproveErr } = await clientA
      .from('recipes')
      .update({ verified: true, is_public: true, review_status: 'approved' })
      .eq('id', privateRecipeId);
    expect(selfApproveErr).not.toBeNull();
  }, 30000);
});
