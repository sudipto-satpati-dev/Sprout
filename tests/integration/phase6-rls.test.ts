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

describe.skipIf(!hasSupabaseEnv)('Phase 6 workouts RLS isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const userAPassword = 'SproutPhase6!123';
  const userBPassword = 'SproutPhase6!456';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  const userAEmail = `phase6_rls_a_${suffix}@example.com`;
  const userBEmail = `phase6_rls_b_${suffix}@example.com`;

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

  it('isolates custom exercises, templates, sessions, and sets between users', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientA.auth.signInWithPassword({
      email: userAEmail,
      password: userAPassword,
    });

    const customExId = crypto.randomUUID();
    const templateId = crypto.randomUUID();
    const tplExId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    const setId = crypto.randomUUID();

    // User A can read global seeded exercises
    const { data: globalEx } = await clientA
      .from('exercises')
      .select('id')
      .is('created_by', null)
      .limit(1);
    expect((globalEx ?? []).length).toBeGreaterThan(0);

    // User A creates a custom exercise, template, session, and set
    const { error: exErr } = await clientA.from('exercises').insert({
      id: customExId,
      name: `User A Custom Press ${suffix}`,
      primary_muscle: 'chest',
      equipment: 'dumbbell',
      is_cardio: false,
      met: 5.0,
      created_by: userAId,
    });
    expect(exErr).toBeNull();

    const { error: tplErr } = await clientA.from('workout_templates').insert({
      id: templateId,
      user_id: userAId,
      name: 'User A Push',
    });
    expect(tplErr).toBeNull();

    const { error: tplExErr } = await clientA
      .from('workout_template_exercises')
      .insert({
        id: tplExId,
        template_id: templateId,
        exercise_id: customExId,
        position: 0,
        target_sets: 3,
        target_reps_min: 8,
        target_reps_max: 12,
        rest_seconds: 90,
      });
    expect(tplExErr).toBeNull();

    const { error: sessErr } = await clientA.from('workout_sessions').insert({
      id: sessionId,
      user_id: userAId,
      template_id: templateId,
      name: 'User A Push',
      log_date: '2026-12-16',
      started_at: '2026-12-16T08:00:00.000Z',
      ended_at: '2026-12-16T08:45:00.000Z',
      est_kcal_burned: 260,
    });
    expect(sessErr).toBeNull();

    const { error: setErr } = await clientA.from('workout_sets').insert({
      id: setId,
      session_id: sessionId,
      user_id: userAId,
      exercise_id: customExId,
      exercise_position: 0,
      set_index: 0,
      reps: 8,
      weight_kg: 60,
      is_warmup: false,
      is_pr: false,
      est_1rm: 76,
    });
    expect(setErr).toBeNull();

    // Sign in as User B
    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await clientB.auth.signInWithPassword({
      email: userBEmail,
      password: userBPassword,
    });

    const [bCustomEx, bTemplates, bTplEx, bSessions, bSets] = await Promise.all([
      clientB.from('exercises').select('*').eq('id', customExId),
      clientB.from('workout_templates').select('*').eq('id', templateId),
      clientB.from('workout_template_exercises').select('*').eq('id', tplExId),
      clientB.from('workout_sessions').select('*').eq('id', sessionId),
      clientB.from('workout_sets').select('*').eq('id', setId),
    ]);

    expect(bCustomEx.data).toEqual([]);
    expect(bTemplates.data).toEqual([]);
    expect(bTplEx.data).toEqual([]);
    expect(bSessions.data).toEqual([]);
    expect(bSets.data).toEqual([]);

    // User B cannot attach a set to User A's session or use User A's custom exercise
    const { error: crossSetErr } = await clientB.from('workout_sets').insert({
      session_id: sessionId,
      user_id: userBId,
      exercise_id: customExId,
      exercise_position: 0,
      set_index: 0,
      reps: 10,
      weight_kg: 50,
    });
    expect(crossSetErr).not.toBeNull();

    // User B cannot delete User A's session or template
    await clientB.from('workout_sessions').delete().eq('id', sessionId);
    const { data: stillThere } = await clientA
      .from('workout_sessions')
      .select('id')
      .eq('id', sessionId);
    expect(stillThere).toHaveLength(1);
  }, 30000);
});
