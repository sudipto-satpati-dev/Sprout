import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_JSON_PATH = resolve(process.cwd(), 'supabase/seed/exercises.json');
const BATCH_SIZE = 100;

function loadDotEnvLocal() {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return {};

  const parsed = {};
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    parsed[key] = val.replace(/^['"]|['"]$/g, '');
  }
  return parsed;
}

export function parseExercisesJson(jsonText) {
  const raw = JSON.parse(jsonText);
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('exercises.json must contain a non-empty array of exercises');
  }

  const seen = new Set();
  const rows = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const primaryMuscle =
      typeof item?.primary_muscle === 'string' ? item.primary_muscle.trim().toLowerCase() : '';

    if (!name) {
      throw new Error(`Exercise index ${i}: missing name`);
    }
    if (!primaryMuscle) {
      throw new Error(`Exercise "${name}": missing primary_muscle`);
    }

    const key = name.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Duplicate exercise name in exercises.json: "${name}"`);
    }
    seen.add(key);

    const secondaryMuscles = Array.isArray(item.secondary_muscles)
      ? item.secondary_muscles
          .map((m) => String(m).trim().toLowerCase())
          .filter(Boolean)
      : [];

    const equipment =
      typeof item.equipment === 'string' && item.equipment.trim()
        ? item.equipment.trim().toLowerCase()
        : null;

    const met =
      typeof item.met === 'number' && Number.isFinite(item.met) && item.met > 0
        ? Math.round(item.met * 10) / 10
        : null;

    rows.push({
      name,
      primary_muscle: primaryMuscle,
      secondary_muscles: secondaryMuscles,
      equipment,
      is_cardio: Boolean(item.is_cardio),
      met,
      instructions:
        typeof item.instructions === 'string' && item.instructions.trim()
          ? item.instructions.trim()
          : null,
      created_by: null,
    });
  }

  return rows;
}

async function importExercises(jsonPath = DEFAULT_JSON_PATH) {
  const envFromFile = loadDotEnvLocal();
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || envFromFile.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || envFromFile.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env / .env.local',
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const rows = parseExercisesJson(readFileSync(jsonPath, 'utf8'));

  // Fetch existing global exercises to support idempotent updates even on partial unique index
  const { data: existingRows, error: fetchError } = await supabase
    .from('exercises')
    .select('id, name')
    .is('created_by', null);

  if (fetchError) {
    throw new Error(`Failed to fetch existing global exercises: ${fetchError.message}`);
  }

  const existingIdByName = new Map();
  for (const row of existingRows ?? []) {
    existingIdByName.set(String(row.name).toLowerCase(), row.id);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const row of rows) {
    const existingId = existingIdByName.get(row.name.toLowerCase());
    if (existingId) {
      toUpdate.push({ id: existingId, ...row });
    } else {
      toInsert.push(row);
    }
  }

  for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
    const chunk = toInsert.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from('exercises').insert(chunk);
    if (error) {
      throw new Error(`Failed inserting exercises batch ${i}: ${error.message}`);
    }
  }

  for (let i = 0; i < toUpdate.length; i += BATCH_SIZE) {
    const chunk = toUpdate.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from('exercises')
      .upsert(chunk, { onConflict: 'id' });
    if (error) {
      throw new Error(`Failed updating exercises batch ${i}: ${error.message}`);
    }
  }

  console.log(
    `Imported exercises successfully: ${rows.length} total (${toInsert.length} inserted, ${toUpdate.length} updated).`,
  );
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const customPath = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_JSON_PATH;
  importExercises(customPath).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
