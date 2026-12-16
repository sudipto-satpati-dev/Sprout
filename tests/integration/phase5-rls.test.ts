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

describe.skipIf(!hasSupabaseEnv)(
  'Phase 5 body, habits, and check-ins RLS isolation',
  () => {
    const admin = hasSupabaseEnv
      ? createClient<Database>(env.url, env.serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

    const userAPassword = 'SproutPhase5!123';
    const userBPassword = 'SproutPhase5!456';
    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

    let userAId = '';
    let userBId = '';
    const userAEmail = `phase5_rls_a_${suffix}@example.com`;
    const userBEmail = `phase5_rls_b_${suffix}@example.com`;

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

    it('prevents User B from reading, mutating, or attaching habit logs to User A records', async () => {
      const clientA = createClient<Database>(env.url, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await clientA.auth.signInWithPassword({
        email: userAEmail,
        password: userAPassword,
      });

      const measId = crypto.randomUUID();
      const photoId = crypto.randomUUID();
      const checkinId = crypto.randomUUID();
      const habitId = crypto.randomUUID();
      const habitLogId = crypto.randomUUID();

      const { error: measErr } = await clientA.from('body_measurements').insert({
        id: measId,
        user_id: userAId,
        log_date: '2026-12-16',
        waist_cm: 81.5,
      });
      expect(measErr).toBeNull();

      const { error: photoErr } = await clientA.from('progress_photos').insert({
        id: photoId,
        user_id: userAId,
        log_date: '2026-12-16',
        storage_path: `${userAId}/${photoId}.jpg`,
        angle: 'front',
      });
      expect(photoErr).toBeNull();

      const { error: checkinErr } = await clientA.from('daily_checkins').insert({
        id: checkinId,
        user_id: userAId,
        log_date: '2026-12-16',
        sleep_hours: 7.5,
        mood: 4,
        energy: 4,
        stress: 2,
        is_rest_day: true,
      });
      expect(checkinErr).toBeNull();

      const { error: habitErr } = await clientA.from('habits').insert({
        id: habitId,
        user_id: userAId,
        name: 'Morning stretch',
        icon: 'leaf',
        color: 'green',
        kind: 'boolean',
      });
      expect(habitErr).toBeNull();

      const { error: habitLogErr } = await clientA.from('habit_logs').insert({
        id: habitLogId,
        habit_id: habitId,
        user_id: userAId,
        log_date: '2026-12-16',
        value: 1,
        status: 'done',
      });
      expect(habitLogErr).toBeNull();

      const clientB = createClient<Database>(env.url, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await clientB.auth.signInWithPassword({
        email: userBEmail,
        password: userBPassword,
      });

      const [bMeas, bPhotos, bCheckins, bHabits, bHabitLogs] = await Promise.all([
        clientB.from('body_measurements').select('*').eq('id', measId),
        clientB.from('progress_photos').select('*').eq('id', photoId),
        clientB.from('daily_checkins').select('*').eq('id', checkinId),
        clientB.from('habits').select('*').eq('id', habitId),
        clientB.from('habit_logs').select('*').eq('id', habitLogId),
      ]);

      expect(bMeas.data).toEqual([]);
      expect(bPhotos.data).toEqual([]);
      expect(bCheckins.data).toEqual([]);
      expect(bHabits.data).toEqual([]);
      expect(bHabitLogs.data).toEqual([]);

      // User B cannot attach a habit_log to User A's habit_id
      const { error: crossHabitLogErr } = await clientB.from('habit_logs').insert({
        habit_id: habitId,
        user_id: userBId,
        log_date: '2026-12-16',
        value: 1,
        status: 'done',
      });
      expect(crossHabitLogErr).not.toBeNull();

      // User B cannot delete User A's habit
      await clientB.from('habits').delete().eq('id', habitId);
      const { data: stillThere } = await clientA
        .from('habits')
        .select('id')
        .eq('id', habitId);
      expect(stillThere).toHaveLength(1);

      // User B cannot upload into User A's private progress-photos folder
      const { error: storageErr } = await clientB.storage
        .from('progress-photos')
        .upload(`${userAId}/intrusion.jpg`, new Blob(['fake'], { type: 'image/jpeg' }), {
          contentType: 'image/jpeg',
        });
      expect(storageErr).not.toBeNull();
    }, 30000);
  },
);
