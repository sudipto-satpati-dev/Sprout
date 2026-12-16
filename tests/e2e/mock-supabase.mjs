import { randomUUID } from 'node:crypto';
import http from 'node:http';

const NEW_USER_ID = '00000000-0000-4000-8000-000000000001';
const MAIN_USER_ID = '00000000-0000-4000-8000-000000000002';
const FRIEND_USER_ID = '00000000-0000-4000-8000-000000000003';
const GROUP_ID = '10000000-0000-4000-8000-000000000001';
const FOOD_ROTI_ID = '20000000-0000-4000-8000-000000000001';
const FOOD_DAL_ID = '20000000-0000-4000-8000-000000000002';
const FOOD_OATS_ID = '20000000-0000-4000-8000-000000000003';
const EX_BENCH_ID = '30000000-0000-4000-8000-000000000001';
const TPL_PUSH_ID = '40000000-0000-4000-8000-000000000001';
const RECIPE_OATS_ID = '50000000-0000-4000-8000-000000000001';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function createInitialDb() {
  const today = todayIso();
  return {
    users: [
      {
        id: NEW_USER_ID,
        email: 'newuser@sprout.test',
        password: 'Password123!',
        role: 'authenticated',
      },
      {
        id: MAIN_USER_ID,
        email: 'main@sprout.test',
        password: 'Password123!',
        role: 'authenticated',
      },
      {
        id: FRIEND_USER_ID,
        email: 'riya@sprout.test',
        password: 'Password123!',
        role: 'authenticated',
      },
    ],
    profiles: [
      {
        id: NEW_USER_ID,
        username: 'new_sprout',
        display_name: 'New Sprout',
        avatar_url: null,
        role: 'user',
        sex: null,
        birth_date: null,
        height_cm: null,
        activity_level: 'light',
        goal: 'maintain',
        start_weight_kg: null,
        target_weight_kg: null,
        weekly_pace_kg: 0.5,
        diet: 'omnivore',
        allergies: [],
        cuisines: [],
        calorie_target: 2000,
        protein_target_g: 120,
        carb_target_g: 220,
        fat_target_g: 60,
        water_target_ml: 2500,
        eating_out_avg_cost: null,
        unit_system: 'metric',
        timezone: 'UTC',
        theme: 'light',
        hide_calories: false,
        onboarded: false,
        created_at: new Date().toISOString(),
      },
      {
        id: MAIN_USER_ID,
        username: 'arjun_fit',
        display_name: 'Arjun',
        avatar_url: null,
        role: 'user',
        sex: 'male',
        birth_date: '1996-05-14',
        height_cm: 175,
        activity_level: 'moderate',
        goal: 'lose',
        start_weight_kg: 76,
        target_weight_kg: 70,
        weekly_pace_kg: 0.5,
        diet: 'vegetarian',
        allergies: ['peanuts'],
        cuisines: ['Indian'],
        calorie_target: 2150,
        protein_target_g: 130,
        carb_target_g: 240,
        fat_target_g: 60,
        water_target_ml: 2500,
        eating_out_avg_cost: 12,
        unit_system: 'metric',
        timezone: 'UTC',
        theme: 'light',
        hide_calories: false,
        onboarded: true,
        created_at: new Date().toISOString(),
      },
      {
        id: FRIEND_USER_ID,
        username: 'riya_lifts',
        display_name: 'Riya',
        avatar_url: null,
        role: 'user',
        sex: 'female',
        birth_date: '1997-08-20',
        height_cm: 165,
        activity_level: 'active',
        goal: 'maintain',
        start_weight_kg: 58,
        target_weight_kg: 58,
        weekly_pace_kg: 0,
        diet: 'vegetarian',
        allergies: [],
        cuisines: ['Indian'],
        calorie_target: 1950,
        protein_target_g: 110,
        carb_target_g: 210,
        fat_target_g: 65,
        water_target_ml: 2500,
        eating_out_avg_cost: null,
        unit_system: 'metric',
        timezone: 'UTC',
        theme: 'light',
        hide_calories: false,
        onboarded: true,
        created_at: new Date().toISOString(),
      },
    ],
    foods: [
      {
        id: FOOD_ROTI_ID,
        name: 'Roti / Chapati',
        name_norm: 'roti / chapati',
        brand: null,
        cuisine: 'Indian',
        kcal_100: 260,
        protein_100: 8,
        carbs_100: 50,
        fat_100: 3,
        fiber_100: 5,
        sugar_100: 1,
        sodium_mg_100: 180,
        is_liquid: false,
        default_serving_g: 40,
        default_serving_label: '1 piece (40 g)',
        source: 'seed',
        source_ref: 'seed:roti',
        verified: true,
        confidence: 1,
        created_by: null,
        merged_into: null,
        created_at: new Date().toISOString(),
      },
      {
        id: FOOD_DAL_ID,
        name: 'Tadka Dal',
        name_norm: 'tadka dal',
        brand: null,
        cuisine: 'Indian',
        kcal_100: 115,
        protein_100: 6.5,
        carbs_100: 15,
        fat_100: 3.2,
        fiber_100: 4.5,
        sugar_100: 1,
        sodium_mg_100: 240,
        is_liquid: false,
        default_serving_g: 250,
        default_serving_label: '1 bowl (250 g)',
        source: 'seed',
        source_ref: 'seed:dal',
        verified: true,
        confidence: 1,
        created_by: null,
        merged_into: null,
        created_at: new Date().toISOString(),
      },
      {
        id: FOOD_OATS_ID,
        name: 'Rolled Oats',
        name_norm: 'rolled oats',
        brand: null,
        cuisine: 'Continental',
        kcal_100: 380,
        protein_100: 13,
        carbs_100: 66,
        fat_100: 7,
        fiber_100: 10,
        sugar_100: 1,
        sodium_mg_100: 4,
        is_liquid: false,
        default_serving_g: 50,
        default_serving_label: '1 bowl (50 g)',
        source: 'seed',
        source_ref: 'seed:oats',
        verified: true,
        confidence: 1,
        created_by: null,
        merged_into: null,
        created_at: new Date().toISOString(),
      },
    ],
    food_aliases: [
      { id: randomUUID(), food_id: FOOD_ROTI_ID, alias: 'roti', alias_norm: 'roti' },
      {
        id: randomUUID(),
        food_id: FOOD_ROTI_ID,
        alias: 'chapati',
        alias_norm: 'chapati',
      },
      { id: randomUUID(), food_id: FOOD_DAL_ID, alias: 'dal', alias_norm: 'dal' },
      { id: randomUUID(), food_id: FOOD_OATS_ID, alias: 'oats', alias_norm: 'oats' },
    ],
    food_units: [
      { id: randomUUID(), food_id: FOOD_ROTI_ID, unit: 'piece', grams: 40 },
      { id: randomUUID(), food_id: FOOD_DAL_ID, unit: 'bowl', grams: 250 },
      { id: randomUUID(), food_id: FOOD_OATS_ID, unit: 'cup', grams: 90 },
    ],
    generic_units: [
      { unit: 'g', grams: 1, note: 'Gram' },
      { unit: 'ml', grams: 1, note: 'Milliliter' },
      { unit: 'tsp', grams: 5, note: 'Teaspoon' },
      { unit: 'tbsp', grams: 15, note: 'Tablespoon' },
      { unit: 'cup', grams: 240, note: 'Cup' },
      { unit: 'glass', grams: 250, note: 'Glass' },
      { unit: 'bowl', grams: 250, note: 'Bowl' },
    ],
    food_favorites: [],
    food_reports: [],
    meal_logs: [],
    meal_log_items: [],
    water_logs: [],
    weight_logs: [
      {
        id: randomUUID(),
        user_id: MAIN_USER_ID,
        log_date: today,
        weight_kg: 75.5,
        note: null,
        created_at: new Date().toISOString(),
      },
    ],
    body_measurements: [],
    progress_photos: [],
    daily_checkins: [],
    exercises: [
      {
        id: EX_BENCH_ID,
        name: 'Barbell Bench Press',
        primary_muscle: 'chest',
        secondary_muscles: ['triceps', 'shoulders'],
        equipment: 'barbell',
        is_cardio: false,
        met: 6,
        instructions: 'Lower barbell to chest with control and press up.',
        created_by: null,
        created_at: new Date().toISOString(),
      },
    ],
    workout_templates: [
      {
        id: TPL_PUSH_ID,
        user_id: MAIN_USER_ID,
        name: 'Push Day',
        notes: 'Chest and triceps focus',
        created_at: new Date().toISOString(),
      },
    ],
    workout_template_exercises: [
      {
        id: randomUUID(),
        template_id: TPL_PUSH_ID,
        exercise_id: EX_BENCH_ID,
        position: 0,
        target_sets: 2,
        target_reps_min: 8,
        target_reps_max: 10,
        rest_seconds: 90,
      },
    ],
    workout_sessions: [],
    workout_sets: [],
    habits: [],
    habit_logs: [],
    pantry_items: [
      {
        id: randomUUID(),
        user_id: MAIN_USER_ID,
        food_id: FOOD_OATS_ID,
        name: 'Rolled Oats',
        quantity: 500,
        unit: 'g',
        grams: 500,
        expires_on: null,
        is_staple: false,
        category: 'grains',
        updated_at: new Date().toISOString(),
      },
    ],
    recipes: [
      {
        id: RECIPE_OATS_ID,
        user_id: null,
        title: 'Warm Cinnamon Oatmeal Bowl',
        description: 'Quick comforting breakfast bowl made with pantry oats.',
        cuisine: 'Continental',
        diet: 'vegetarian',
        servings: 1,
        prep_min: 5,
        cook_min: 8,
        difficulty: 'easy',
        ingredients: [
          {
            name: 'Rolled Oats',
            food_id: FOOD_OATS_ID,
            quantity: 60,
            unit: 'g',
            grams: 60,
            optional: false,
          },
        ],
        steps: [
          { n: 1, text: 'Simmer oats with water for 6 minutes.', timer_seconds: 360 },
          { n: 2, text: 'Serve warm.', timer_seconds: null },
        ],
        kcal_per_serving: 228,
        protein_per_serving: 8,
        carbs_per_serving: 40,
        fat_per_serving: 4,
        source: 'curated',
        is_public: true,
        verified: true,
        review_status: 'approved',
        tags: ['breakfast', 'quick'],
        created_at: new Date().toISOString(),
      },
    ],
    recipe_favorites: [],
    recipe_cooks: [],
    shopping_items: [],
    friendships: [],
    groups: [
      {
        id: GROUP_ID,
        name: 'Morning Warriors',
        description: 'Daily accountability crew',
        icon: 'flame',
        owner_id: FRIEND_USER_ID,
        invite_code: 'WARR1234',
        created_at: new Date().toISOString(),
      },
    ],
    group_members: [
      {
        group_id: GROUP_ID,
        user_id: FRIEND_USER_ID,
        role: 'owner',
        share_settings: {
          habits: true,
          workouts: true,
          water: true,
          streaks: true,
          home_cooking: true,
          calories: false,
          weight: false,
          photos: false,
        },
        joined_at: new Date().toISOString(),
      },
    ],
    challenges: [],
    reactions: [],
    activity_events: [],
    notifications: [],
    reminder_settings: [],
    push_subscriptions: [],
    weekly_reviews: [],
    ai_usage: [],
    ai_cache: [],
  };
}

let db = createInitialDb();

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
  });
}

function makeFakeJwt(userId) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url',
  );
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      aud: 'authenticated',
      role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 86400,
    }),
  ).toString('base64url');
  return `${header}.${payload}.mock-sig`;
}

function decodeUserIdFromReq(req) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(str.slice(start));
  return parts.map((s) => s.trim()).filter(Boolean);
}

function matchFilterExpr(row, expr) {
  if (expr.startsWith('and(') && expr.endsWith(')')) {
    const subParts = splitTopLevelCommas(expr.slice(4, -1));
    return subParts.every((sub) => matchFilterExpr(row, sub));
  }
  if (expr.startsWith('or(') && expr.endsWith(')')) {
    const subParts = splitTopLevelCommas(expr.slice(3, -1));
    return subParts.some((sub) => matchFilterExpr(row, sub));
  }
  const dotIdx = expr.indexOf('.');
  if (dotIdx <= 0) return false;
  const col = expr.slice(0, dotIdx);
  const opVal = expr.slice(dotIdx + 1);
  if (opVal.startsWith('eq.')) return String(row[col]) === opVal.slice(3);
  if (opVal.startsWith('neq.')) return String(row[col]) !== opVal.slice(4);
  if (opVal === 'is.null') return row[col] === null || row[col] === undefined;
  if (opVal === 'is.true') return row[col] === true;
  if (opVal === 'is.false') return row[col] === false;
  return false;
}

function applyPostgrestFilters(rows, searchParams) {
  let result = [...rows];
  for (const [key, val] of searchParams.entries()) {
    if (
      key === 'select' ||
      key === 'order' ||
      key === 'limit' ||
      key === 'offset' ||
      key === 'on_conflict'
    ) {
      continue;
    }

    if (key === 'or') {
      const inner = val.replace(/^\(/, '').replace(/\)$/, '');
      const parts = splitTopLevelCommas(inner);
      result = result.filter((row) => parts.some((expr) => matchFilterExpr(row, expr)));
      continue;
    }

    if (val.startsWith('eq.')) {
      const target = val.slice(3);
      result = result.filter((r) => String(r[key]) === target);
    } else if (val.startsWith('neq.')) {
      const target = val.slice(4);
      result = result.filter((r) => String(r[key]) !== target);
    } else if (val.startsWith('gte.')) {
      const target = val.slice(4);
      result = result.filter((r) => String(r[key] ?? '') >= target);
    } else if (val.startsWith('lte.')) {
      const target = val.slice(4);
      result = result.filter((r) => String(r[key] ?? '') <= target);
    } else if (val.startsWith('is.')) {
      const target = val.slice(3);
      if (target === 'null') {
        result = result.filter((r) => r[key] === null || r[key] === undefined);
      } else if (target === 'true') {
        result = result.filter((r) => r[key] === true);
      } else if (target === 'false') {
        result = result.filter((r) => r[key] === false);
      }
    } else if (val.startsWith('in.(')) {
      const list = val
        .slice(4, -1)
        .split(',')
        .map((x) => x.replace(/^"|"$/g, ''));
      result = result.filter((r) => list.includes(String(r[key])));
    } else if (val.startsWith('ilike.')) {
      const pattern = val.slice(6).replace(/%/g, '').toLowerCase();
      result = result.filter((r) =>
        String(r[key] ?? '')
          .toLowerCase()
          .includes(pattern),
      );
    }
  }

  const orderParam = searchParams.get('order');
  if (orderParam) {
    const first = orderParam.split(',')[0];
    const [col, dir] = first.split('.');
    const desc = dir === 'desc';
    result.sort((a, b) => {
      const av = a[col];
      const bv = b[col];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      return (av < bv ? -1 : 1) * (desc ? -1 : 1);
    });
  }

  const limitParam = searchParams.get('limit');
  if (limitParam) {
    const n = Number.parseInt(limitParam, 10);
    if (Number.isFinite(n)) result = result.slice(0, n);
  }

  return result;
}

function enrichJoinedSelect(table, rows, selectStr) {
  if (!selectStr) return rows;
  return rows.map((row) => {
    const copy = { ...row };
    if (table === 'meal_logs' && selectStr.includes('meal_log_items')) {
      copy.meal_log_items = db.meal_log_items.filter((i) => i.meal_log_id === row.id);
    }
    if (
      table === 'workout_templates' &&
      selectStr.includes('workout_template_exercises')
    ) {
      copy.workout_template_exercises = db.workout_template_exercises
        .filter((te) => te.template_id === row.id)
        .map((te) => ({
          ...te,
          exercises: db.exercises.find((e) => e.id === te.exercise_id) ?? null,
        }));
    }
    if (table === 'workout_sessions' && selectStr.includes('workout_sets')) {
      copy.workout_sets = db.workout_sets
        .filter((s) => s.session_id === row.id)
        .map((s) => ({
          ...s,
          exercises: db.exercises.find((e) => e.id === s.exercise_id) ?? null,
        }));
    }
    if (table === 'group_members' && selectStr.includes('groups')) {
      copy.groups = db.groups.find((g) => g.id === row.group_id) ?? null;
    }
    return copy;
  });
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

export function startMockSupabaseServer(port = 54399) {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const pathname = url.pathname;

    if (pathname === '/__test/reset' && req.method === 'POST') {
      db = createInitialDb();
      return sendJson(res, 200, { reset: true });
    }

    if (pathname === '/auth/v1/settings') {
      return sendJson(res, 200, { external: { google: false } });
    }

    if (pathname === '/auth/v1/token' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const user = db.users.find(
        (u) => u.email === body.email && u.password === body.password,
      );
      if (!user) {
        return sendJson(res, 400, {
          error: 'invalid_grant',
          error_description: 'Invalid login credentials',
        });
      }
      const token = makeFakeJwt(user.id);
      return sendJson(res, 200, {
        access_token: token,
        token_type: 'bearer',
        expires_in: 86400,
        expires_at: Math.floor(Date.now() / 1000) + 86400,
        refresh_token: `refresh-${user.id}`,
        user: {
          id: user.id,
          email: user.email,
          aud: 'authenticated',
          role: 'authenticated',
        },
      });
    }

    if (pathname === '/auth/v1/user' && req.method === 'GET') {
      const uid = decodeUserIdFromReq(req);
      const user = db.users.find((u) => u.id === uid);
      if (!user) return sendJson(res, 401, { message: 'Invalid JWT' });
      return sendJson(res, 200, {
        id: user.id,
        email: user.email,
        aud: 'authenticated',
        role: 'authenticated',
      });
    }

    if (pathname === '/auth/v1/logout' && req.method === 'POST') {
      return sendJson(res, 204, {});
    }

    if (pathname.startsWith('/rest/v1/rpc/')) {
      const fn = pathname.replace('/rest/v1/rpc/', '');
      const body = await readJsonBody(req);
      const uid = decodeUserIdFromReq(req) ?? MAIN_USER_ID;

      if (fn === 'search_foods') {
        const q = String(body.q ?? '')
          .toLowerCase()
          .trim();
        const lim = Number(body.lim ?? 15);
        const matches = db.foods
          .filter((f) => {
            if (f.name_norm.includes(q)) return true;
            return db.food_aliases.some(
              (a) => a.food_id === f.id && a.alias_norm.includes(q),
            );
          })
          .slice(0, lim)
          .map((f) => ({
            ...f,
            score: f.name_norm === q ? 1 : 0.85,
          }));
        return sendJson(res, 200, matches);
      }

      if (fn === 'preview_group_invite') {
        const code = String(body.p_code ?? '')
          .toUpperCase()
          .trim();
        const grp = db.groups.find((g) => g.invite_code === code);
        if (!grp) return sendJson(res, 200, []);
        const memberCount = db.group_members.filter((m) => m.group_id === grp.id).length;
        return sendJson(res, 200, [
          { id: grp.id, name: grp.name, icon: grp.icon, member_count: memberCount },
        ]);
      }

      if (fn === 'join_group') {
        const code = String(body.p_code ?? '')
          .toUpperCase()
          .trim();
        const grp = db.groups.find((g) => g.invite_code === code);
        if (!grp) return sendJson(res, 400, { message: 'Invalid invite code' });
        const exists = db.group_members.some(
          (m) => m.group_id === grp.id && m.user_id === uid,
        );
        if (!exists) {
          db.group_members.push({
            group_id: grp.id,
            user_id: uid,
            role: 'member',
            share_settings: {
              habits: true,
              workouts: true,
              water: true,
              streaks: true,
              home_cooking: true,
              calories: false,
              weight: false,
              photos: false,
            },
            joined_at: new Date().toISOString(),
          });
        }
        return sendJson(res, 200, grp.id);
      }

      if (fn === 'group_leaderboard') {
        const gid = body.p_group;
        const members = db.group_members.filter((m) => m.group_id === gid);
        const rows = members.map((m) => {
          const p = db.profiles.find((pr) => pr.id === m.user_id);
          return {
            user_id: m.user_id,
            username: p?.username ?? 'member',
            display_name: p?.display_name ?? null,
            avatar_url: null,
            score: m.user_id === FRIEND_USER_ID ? 40 : 10,
            workouts: m.share_settings.workouts
              ? m.user_id === FRIEND_USER_ID
                ? 4
                : 1
              : null,
            habit_pct: m.share_settings.habits ? 80 : null,
            water_days: m.share_settings.water ? 3 : null,
            logging_days: m.share_settings.calories ? 5 : null,
            streak: m.share_settings.streaks ? 2 : null,
            home_meals: m.share_settings.home_cooking ? 4 : null,
          };
        });
        return sendJson(res, 200, rows);
      }

      if (
        fn === 'group_challenges_progress' ||
        fn === 'group_feed' ||
        fn === 'friends_summary'
      ) {
        return sendJson(res, 200, []);
      }

      if (fn === 'get_weekly_review_stats') {
        return sendJson(res, 200, {
          week_start: body.p_week_start ?? todayIso(),
          week_end: todayIso(),
          calorie_target: 2150,
          water_target_ml: 2500,
          avg_kcal: 1950,
          avg_protein_g: 120,
          avg_carbs_g: 210,
          avg_fat_g: 60,
          avg_fiber_g: 25,
          logging_days: 4,
          days_on_target: 3,
          total_meals: 10,
          home_meals: 8,
          workouts_count: 2,
          workout_minutes: 95,
          water_days: 4,
          avg_sleep_hours: 7.5,
          avg_mood: 4,
          avg_energy: 4,
          weight_delta_kg: -0.3,
          habit_done_count: 10,
          habit_scheduled_count: 14,
          daily_calories: [],
        });
      }

      if (fn === 'is_username_available') {
        const u = String(body.p_username ?? '').toLowerCase();
        return sendJson(res, 200, !db.profiles.some((p) => p.username === u));
      }

      return sendJson(res, 200, []);
    }

    if (pathname.startsWith('/rest/v1/')) {
      const tableKey = pathname.replace('/rest/v1/', '');

      let rows = [];
      if (tableKey === 'public_profiles') {
        rows = db.profiles.map((p) => ({
          id: p.id,
          username: p.username,
          display_name: p.display_name,
          avatar_url: p.avatar_url,
        }));
      } else if (tableKey === 'daily_nutrition') {
        rows = [];
      } else if (Array.isArray(db[tableKey])) {
        rows = db[tableKey];
      } else {
        return sendJson(res, 200, []);
      }

      const prefer = String(req.headers.prefer || '');
      const accept = String(req.headers.accept || '');
      const wantsSingle = accept.includes('application/vnd.pgrst.object+json');
      const wantsHead = req.method === 'HEAD';

      if (req.method === 'GET' || req.method === 'HEAD') {
        const filtered = applyPostgrestFilters(rows, url.searchParams);
        const enriched = enrichJoinedSelect(
          tableKey,
          filtered,
          url.searchParams.get('select') || '',
        );

        const headers = {};
        if (prefer.includes('count=exact')) {
          headers['Content-Range'] =
            `0-${Math.max(0, enriched.length - 1)}/${enriched.length}`;
        }

        if (wantsHead) {
          res.writeHead(200, headers);
          res.end();
          return;
        }
        if (wantsSingle) {
          if (enriched.length === 0) {
            return sendJson(res, 406, { code: 'PGRST116', message: 'No rows' }, headers);
          }
          return sendJson(res, 200, enriched[0], headers);
        }
        return sendJson(res, 200, enriched, headers);
      }

      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const items = Array.isArray(body) ? body : [body];
        const onConflict = url.searchParams.get('on_conflict');
        const inserted = [];

        for (const item of items) {
          const next = {
            id: item.id || randomUUID(),
            created_at: item.created_at || new Date().toISOString(),
            ...item,
          };

          if (onConflict && prefer.includes('resolution=merge-duplicates')) {
            const conflictCols = onConflict.split(',');
            const existingIdx = db[tableKey].findIndex((r) =>
              conflictCols.every((c) => String(r[c]) === String(next[c])),
            );
            if (existingIdx >= 0) {
              db[tableKey][existingIdx] = { ...db[tableKey][existingIdx], ...next };
              inserted.push(db[tableKey][existingIdx]);
              continue;
            }
          }

          db[tableKey].push(next);
          inserted.push(next);
        }

        if (wantsSingle) {
          return sendJson(res, 201, inserted[0] ?? null);
        }
        return sendJson(res, 201, inserted);
      }

      if (req.method === 'PATCH') {
        const body = await readJsonBody(req);
        const matching = applyPostgrestFilters(db[tableKey], url.searchParams);
        const ids = new Set(matching.map((m) => m.id));
        const updated = [];
        db[tableKey] = db[tableKey].map((row) => {
          if (ids.size > 0 ? ids.has(row.id) : matching.includes(row)) {
            const next = { ...row, ...body };
            updated.push(next);
            return next;
          }
          return row;
        });
        if (wantsSingle) return sendJson(res, 200, updated[0] ?? null);
        return sendJson(res, 200, updated);
      }

      if (req.method === 'DELETE') {
        const matching = new Set(applyPostgrestFilters(db[tableKey], url.searchParams));
        db[tableKey] = db[tableKey].filter((row) => !matching.has(row));
        return sendJson(res, 200, []);
      }
    }

    return sendJson(res, 404, { error: 'Mock endpoint not found', pathname });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      resolve(server);
    });
  });
}

if (process.argv[1]?.endsWith('mock-supabase.mjs')) {
  const port = Number(process.env.MOCK_SUPABASE_PORT || 54399);
  startMockSupabaseServer(port).then(() => {
    console.log(`Mock Supabase listening on http://127.0.0.1:${port}`);
  });
}
