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

describe.skipIf(!hasSupabaseEnv)('Phase 8 social RLS & privacy isolation', () => {
  const admin = hasSupabaseEnv
    ? createClient<Database>(env.url, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

  const password = 'SproutPhase8!123';
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let userAId = '';
  let userBId = '';
  let userCId = '';
  const userAEmail = `phase8_rls_a_${suffix}@example.com`;
  const userBEmail = `phase8_rls_b_${suffix}@example.com`;
  const userCEmail = `phase8_rls_c_${suffix}@example.com`;

  beforeAll(async () => {
    if (!admin) return;

    const [resA, resB, resC] = await Promise.all([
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
      admin.auth.admin.createUser({
        email: userCEmail,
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
    if (resC.error || !resC.data.user) {
      throw new Error(`Failed to create user C: ${resC.error?.message}`);
    }

    userAId = resA.data.user.id;
    userBId = resB.data.user.id;
    userCId = resC.data.user.id;
  }, 30000);

  afterAll(async () => {
    if (!admin) return;
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
    if (userCId) await admin.auth.admin.deleteUser(userCId);
  }, 30000);

  it('enforces group membership, invite-only joins, friendships RLS, and guarantees private categories never leak', async () => {
    const clientA = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const clientB = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const clientC = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    await Promise.all([
      clientA.auth.signInWithPassword({ email: userAEmail, password }),
      clientB.auth.signInWithPassword({ email: userBEmail, password }),
      clientC.auth.signInWithPassword({ email: userCEmail, password }),
    ]);

    // 1. User A creates Group 1; trigger adds User A as owner
    const { data: group1, error: g1Err } = await clientA
      .from('groups')
      .insert({
        name: 'Privacy Test Group 1',
        icon: 'run',
        owner_id: userAId,
      })
      .select('id, invite_code')
      .single();

    expect(g1Err).toBeNull();
    expect(group1?.id).toBeTruthy();
    const group1Id = group1!.id;
    const inviteCode1 = group1!.invite_code;

    // 2. Non-member User B cannot read Group 1 or insert directly into group_members
    const { data: nonMemberGroup } = await clientB
      .from('groups')
      .select('id')
      .eq('id', group1Id);
    expect(nonMemberGroup ?? []).toHaveLength(0);

    const { error: directInsertMemberErr } = await clientB
      .from('group_members')
      .insert({ group_id: group1Id, user_id: userBId, role: 'member' });
    expect(directInsertMemberErr).not.toBeNull();

    const { error: nonMemberLbErr } = await clientB.rpc('group_leaderboard', {
      p_group: group1Id,
      p_week_start: '2026-12-14',
    });
    expect(nonMemberLbErr).not.toBeNull();

    // Invalid invite code fails
    const { error: badJoinErr } = await clientB.rpc('join_group', {
      p_code: 'INVALID99',
    });
    expect(badJoinErr).not.toBeNull();

    // 3. User B joins Group 1 via join_group RPC
    const { data: joinedId, error: joinErr } = await clientB.rpc('join_group', {
      p_code: inviteCode1,
    });
    expect(joinErr).toBeNull();
    expect(joinedId).toBe(group1Id);

    // 4. User A and User B log data across categories (using admin or own clients)
    const todayDate = '2026-12-16';
    const weekStart = '2026-12-14';

    // User A logs: 2 workouts, 1 water day (2500ml), 1 meal log (home cooked), 1 weight log, 1 habit + log
    const { data: habitA, error: habitAErr } = await clientA
      .from('habits')
      .insert({ user_id: userAId, name: 'Stretch', kind: 'boolean' })
      .select('id')
      .single();
    expect(habitAErr).toBeNull();

    await Promise.all([
      clientA.from('workout_sessions').insert([
        { user_id: userAId, name: 'Push A', log_date: '2026-12-15' },
        { user_id: userAId, name: 'Pull A', log_date: '2026-12-16' },
      ]),
      clientA.from('water_logs').insert({
        user_id: userAId,
        log_date: todayDate,
        amount_ml: 2600,
      }),
      clientA.from('meal_logs').insert({
        user_id: userAId,
        log_date: todayDate,
        meal: 'lunch',
        is_home_cooked: true,
      }),
      clientA.from('weight_logs').insert({
        user_id: userAId,
        log_date: todayDate,
        weight_kg: 74.5,
      }),
      clientA.from('habit_logs').insert({
        habit_id: habitA!.id,
        user_id: userAId,
        log_date: todayDate,
        value: 1,
        status: 'done',
      }),
      clientA.from('activity_events').insert([
        {
          user_id: userAId,
          type: 'workout_done',
          visibility_key: 'workouts',
          payload: { session_name: 'Push A' },
        },
        {
          user_id: userAId,
          type: 'weight_logged',
          visibility_key: 'weight',
          payload: { weight_kg: 74.5 },
        },
        {
          user_id: userAId,
          type: 'calories_logged',
          visibility_key: 'calories',
          payload: { kcal: 1950 },
        },
      ]),
    ]);

    // User B logs: 1 workout, 1 home-cooked meal, 1 habit + log
    const { data: habitB, error: habitBErr } = await clientB
      .from('habits')
      .insert({ user_id: userBId, name: 'Read 10 pages', kind: 'boolean' })
      .select('id')
      .single();
    expect(habitBErr).toBeNull();

    await Promise.all([
      clientB.from('workout_sessions').insert({
        user_id: userBId,
        name: 'Leg Day B',
        log_date: todayDate,
      }),
      clientB.from('meal_logs').insert({
        user_id: userBId,
        log_date: todayDate,
        meal: 'dinner',
        is_home_cooked: true,
      }),
      clientB.from('habit_logs').insert({
        habit_id: habitB!.id,
        user_id: userBId,
        log_date: todayDate,
        value: 1,
        status: 'done',
      }),
    ]);

    // 5. Configure asymmetric share_settings in Group 1:
    // User A shares ONLY workouts + water (everything else false)
    const { error: shareAErr } = await clientA
      .from('group_members')
      .update({
        share_settings: {
          habits: false,
          workouts: true,
          water: true,
          streaks: false,
          home_cooking: false,
          calories: false,
          weight: false,
          photos: false,
        },
      })
      .eq('group_id', group1Id)
      .eq('user_id', userAId);
    expect(shareAErr).toBeNull();

    // User B shares ONLY habits + streaks + calories + home_cooking (workouts & water false)
    const { error: shareBErr } = await clientB
      .from('group_members')
      .update({
        share_settings: {
          habits: true,
          workouts: false,
          water: false,
          streaks: true,
          home_cooking: true,
          calories: true,
          weight: false,
          photos: false,
        },
      })
      .eq('group_id', group1Id)
      .eq('user_id', userBId);
    expect(shareBErr).toBeNull();

    // Member cannot escalate their own role to owner/admin
    const { error: roleEscErr } = await clientB
      .from('group_members')
      .update({ role: 'owner' })
      .eq('group_id', group1Id)
      .eq('user_id', userBId);
    expect(roleEscErr).not.toBeNull();

    // 6. Verify group_leaderboard respects both users' share_settings symmetrically!
    const { data: lbFromB, error: lbBErr } = await clientB.rpc('group_leaderboard', {
      p_group: group1Id,
      p_week_start: weekStart,
    });
    expect(lbBErr).toBeNull();

    const rowAAsSeenByB = lbFromB?.find((r) => r.user_id === userAId);
    const rowBAsSeenByB = lbFromB?.find((r) => r.user_id === userBId);

    expect(rowAAsSeenByB?.workouts).toBe(2);
    expect(rowAAsSeenByB?.water_days).toBe(1);
    expect(rowAAsSeenByB?.habit_pct).toBeNull();
    expect(rowAAsSeenByB?.streak).toBeNull();
    expect(rowAAsSeenByB?.logging_days).toBeNull();
    expect(rowAAsSeenByB?.home_meals).toBeNull();
    // Only shared categories count toward score: 2*10 + 1*3 = 23
    expect(Number(rowAAsSeenByB?.score)).toBe(23);

    expect(rowBAsSeenByB?.workouts).toBeNull();
    expect(rowBAsSeenByB?.home_meals).toBe(1);

    const { data: lbFromA, error: lbAErr } = await clientA.rpc('group_leaderboard', {
      p_group: group1Id,
      p_week_start: weekStart,
    });
    expect(lbAErr).toBeNull();

    const rowBAsSeenByA = lbFromA?.find((r) => r.user_id === userBId);
    expect(rowBAsSeenByA?.workouts).toBeNull(); // User B hid workouts even though B logged 1
    expect(rowBAsSeenByA?.water_days).toBeNull();
    expect(rowBAsSeenByA?.home_meals).toBe(1);
    expect(rowBAsSeenByA?.logging_days).toBe(1);
    expect(rowBAsSeenByA?.habit_pct).not.toBeNull();
    expect(rowBAsSeenByA?.streak).not.toBeNull();

    // Direct raw table reads across users must still be blocked by RLS
    const { data: rawWeightsFromB } = await clientB
      .from('weight_logs')
      .select('*')
      .eq('user_id', userAId);
    expect(rawWeightsFromB ?? []).toHaveLength(0);

    // 7. Verify activity_events RLS & group_feed RPC do not leak private events
    const { data: feedB, error: feedBErr } = await clientB.rpc('group_feed', {
      p_group: group1Id,
      p_limit: 20,
    });
    expect(feedBErr).toBeNull();
    expect(feedB?.map((e) => e.type)).toEqual(['workout_done']);

    const { data: directEventsB } = await clientB
      .from('activity_events')
      .select('type, visibility_key')
      .eq('user_id', userAId);
    expect(directEventsB?.map((e) => e.type)).toEqual(['workout_done']);

    // 8. Cross-group isolation: User A creates Group 2 where User A hides workouts.
    // User C joins ONLY Group 2 and must NOT see User A's workouts in Group 2 feed or leaderboard!
    const { data: group2 } = await clientA
      .from('groups')
      .insert({ name: 'Privacy Test Group 2', icon: 'sprout', owner_id: userAId })
      .select('id, invite_code')
      .single();
    const group2Id = group2!.id;

    await clientA
      .from('group_members')
      .update({
        share_settings: {
          habits: false,
          workouts: false,
          water: false,
          streaks: false,
          home_cooking: false,
          calories: false,
          weight: false,
          photos: false,
        },
      })
      .eq('group_id', group2Id)
      .eq('user_id', userAId);

    await clientC.rpc('join_group', { p_code: group2!.invite_code });

    const { data: feedC } = await clientC.rpc('group_feed', {
      p_group: group2Id,
      p_limit: 20,
    });
    expect(feedC ?? []).toHaveLength(0);

    const { data: directEventsC } = await clientC
      .from('activity_events')
      .select('id')
      .eq('user_id', userAId);
    expect(directEventsC ?? []).toHaveLength(0);

    const { data: lbFromC } = await clientC.rpc('group_leaderboard', {
      p_group: group2Id,
      p_week_start: weekStart,
    });
    const rowAAsSeenByC = lbFromC?.find((r) => r.user_id === userAId);
    expect(rowAAsSeenByC?.workouts).toBeNull();
    expect(Number(rowAAsSeenByC?.score)).toBe(0);

    // 9. Friendships RLS: A -> B pending; A cannot self-accept; C cannot read; B can accept
    const { data: friendship, error: fReqErr } = await clientA
      .from('friendships')
      .insert({ requester_id: userAId, addressee_id: userBId, status: 'pending' })
      .select('id')
      .single();
    expect(fReqErr).toBeNull();

    const { error: selfAcceptErr } = await clientA
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', friendship!.id);
    expect(selfAcceptErr).not.toBeNull();

    const { data: cReadFriendship } = await clientC
      .from('friendships')
      .select('id')
      .eq('id', friendship!.id);
    expect(cReadFriendship ?? []).toHaveLength(0);

    const { error: bAcceptErr } = await clientB
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', friendship!.id);
    expect(bAcceptErr).toBeNull();
  }, 45000);
});
