import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_JSON_PATH = resolve(process.cwd(), 'supabase/seed/recipes.json');
const BATCH_SIZE = 50;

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

function normalizeIngredientKey(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseRecipesJson(jsonText) {
  const raw = JSON.parse(jsonText);
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('recipes.json must contain a non-empty array of recipes');
  }

  const seen = new Set();
  const rows = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const title = typeof item?.title === 'string' ? item.title.trim() : '';
    if (!title) {
      throw new Error(`Recipe index ${i}: missing title`);
    }

    const titleKey = title.toLowerCase();
    if (seen.has(titleKey)) {
      throw new Error(`Duplicate recipe title in recipes.json: "${title}"`);
    }
    seen.add(titleKey);

    if (!Array.isArray(item.ingredients) || item.ingredients.length === 0) {
      throw new Error(`Recipe "${title}": missing ingredients`);
    }
    if (!Array.isArray(item.steps) || item.steps.length === 0) {
      throw new Error(`Recipe "${title}": missing steps`);
    }

    const ingredients = item.ingredients.map((ing, idx) => {
      const name = typeof ing?.name === 'string' ? ing.name.trim() : '';
      if (!name) {
        throw new Error(`Recipe "${title}" ingredient ${idx}: missing name`);
      }
      return {
        name,
        food_id: typeof ing.food_id === 'string' ? ing.food_id : null,
        quantity: Number(ing.quantity) > 0 ? Number(ing.quantity) : 1,
        unit: typeof ing.unit === 'string' && ing.unit.trim() ? ing.unit.trim() : 'g',
        grams: Number(ing.grams) >= 0 ? Number(ing.grams) : 100,
        optional: Boolean(ing.optional),
      };
    });

    const steps = item.steps.map((step, idx) => {
      const text = typeof step?.text === 'string' ? step.text.trim() : '';
      if (!text) {
        throw new Error(`Recipe "${title}" step ${idx}: missing text`);
      }
      const out = {
        n: Number.isInteger(step.n) ? step.n : idx + 1,
        text,
      };
      if (typeof step.timer_seconds === 'number' && step.timer_seconds > 0) {
        out.timer_seconds = Math.round(step.timer_seconds);
      }
      return out;
    });

    rows.push({
      user_id: null,
      title,
      description:
        typeof item.description === 'string' && item.description.trim()
          ? item.description.trim()
          : null,
      cuisine:
        typeof item.cuisine === 'string' && item.cuisine.trim()
          ? item.cuisine.trim()
          : null,
      diet:
        typeof item.diet === 'string' && item.diet.trim()
          ? item.diet.trim().toLowerCase()
          : 'omnivore',
      servings: Math.max(1, Math.round(Number(item.servings) || 1)),
      prep_min:
        typeof item.prep_min === 'number' && item.prep_min >= 0
          ? Math.round(item.prep_min)
          : null,
      cook_min:
        typeof item.cook_min === 'number' && item.cook_min >= 0
          ? Math.round(item.cook_min)
          : null,
      difficulty:
        item.difficulty === 'easy' ||
        item.difficulty === 'medium' ||
        item.difficulty === 'hard'
          ? item.difficulty
          : 'easy',
      ingredients,
      steps,
      tags: Array.isArray(item.tags)
        ? item.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
        : [],
      kcal_per_serving:
        typeof item.kcal_per_serving === 'number'
          ? Math.round(item.kcal_per_serving * 10) / 10
          : null,
      protein_per_serving:
        typeof item.protein_per_serving === 'number'
          ? Math.round(item.protein_per_serving * 10) / 10
          : null,
      carbs_per_serving:
        typeof item.carbs_per_serving === 'number'
          ? Math.round(item.carbs_per_serving * 10) / 10
          : null,
      fat_per_serving:
        typeof item.fat_per_serving === 'number'
          ? Math.round(item.fat_per_serving * 10) / 10
          : null,
      source: 'curated',
      is_public: true,
      verified: true,
      review_status: 'approved',
    });
  }

  return rows;
}

async function resolveIngredientFoodIds(supabase, rows) {
  const uniquePhrases = new Set();
  for (const row of rows) {
    for (const ing of row.ingredients) {
      if (!ing.food_id) {
        uniquePhrases.add(ing.name);
      }
    }
  }

  const foodIdByNorm = new Map();
  const phrases = Array.from(uniquePhrases);

  await Promise.all(
    phrases.map(async (phrase) => {
      const norm = normalizeIngredientKey(phrase);
      if (!norm) return;
      const { data } = await supabase.rpc('search_foods', { q: phrase, lim: 3 });
      if (Array.isArray(data) && data[0]?.id) {
        foodIdByNorm.set(norm, data[0].id);
      }
    }),
  );

  return rows.map((row) => ({
    ...row,
    ingredients: row.ingredients.map((ing) => ({
      ...ing,
      food_id: ing.food_id ?? foodIdByNorm.get(normalizeIngredientKey(ing.name)) ?? null,
    })),
  }));
}

async function importRecipes(jsonPath = DEFAULT_JSON_PATH) {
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

  const parsedRows = parseRecipesJson(readFileSync(jsonPath, 'utf8'));
  const rows = await resolveIngredientFoodIds(supabase, parsedRows);

  const { data: existingRows, error: fetchError } = await supabase
    .from('recipes')
    .select('id, title')
    .is('user_id', null)
    .eq('source', 'curated');

  if (fetchError) {
    throw new Error(`Failed to fetch existing curated recipes: ${fetchError.message}`);
  }

  const existingIdByTitle = new Map();
  for (const row of existingRows ?? []) {
    existingIdByTitle.set(String(row.title).toLowerCase(), row.id);
  }

  const toInsert = [];
  const toUpdate = [];

  for (const row of rows) {
    const existingId = existingIdByTitle.get(row.title.toLowerCase());
    if (existingId) {
      toUpdate.push({ id: existingId, ...row });
    } else {
      toInsert.push(row);
    }
  }

  for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
    const chunk = toInsert.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from('recipes').insert(chunk);
    if (error) {
      throw new Error(`Failed inserting recipes batch ${i}: ${error.message}`);
    }
  }

  for (let i = 0; i < toUpdate.length; i += BATCH_SIZE) {
    const chunk = toUpdate.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from('recipes')
      .upsert(chunk, { onConflict: 'id' });
    if (error) {
      throw new Error(`Failed updating recipes batch ${i}: ${error.message}`);
    }
  }

  console.log(
    `Imported recipes successfully: ${rows.length} total (${toInsert.length} inserted, ${toUpdate.length} updated).`,
  );
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const customPath = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_JSON_PATH;
  importRecipes(customPath).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
