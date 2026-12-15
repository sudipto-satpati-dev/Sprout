import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_CSV_PATH = resolve(process.cwd(), 'supabase/seed/foods.csv');
const BATCH_SIZE = 200;

export const GENERIC_UNITS = [
  { unit: 'g', grams: 1, note: 'Gram' },
  { unit: 'ml', grams: 1, note: 'Milliliter (water-equivalent fallback)' },
  { unit: 'tsp', grams: 5, note: 'Teaspoon' },
  { unit: 'tbsp', grams: 15, note: 'Tablespoon' },
  { unit: 'cup', grams: 240, note: 'Standard cup' },
  { unit: 'glass', grams: 250, note: 'Standard glass' },
  { unit: 'bowl', grams: 250, note: 'Standard medium bowl' },
];

const VALID_SOURCES = new Set(['seed', 'user', 'ai', 'off', 'usda']);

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

export function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function toNumber(raw, fallback = 0) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNumber(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function parseFoodsCsv(csvText) {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('foods.csv must contain a header and at least one food row');
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows = [];

  for (let i = 1; i < lines.length; i++) {
    const vals = parseCsvLine(lines[i]);
    const record = {};
    for (let j = 0; j < headers.length; j++) {
      record[headers[j]] = vals[j] ?? '';
    }

    const name = (record.name ?? '').trim();
    if (!name) {
      throw new Error(`Row ${i + 1}: missing food name`);
    }

    const kcal = toNumber(record.kcal_100, -1);
    if (kcal < 0 || kcal > 950) {
      throw new Error(`Row ${i + 1} (${name}): invalid kcal_100 (${record.kcal_100})`);
    }

    const protein = Math.max(0, toNumber(record.protein_100, 0));
    const carbs = Math.max(0, toNumber(record.carbs_100, 0));
    const fat = Math.max(0, toNumber(record.fat_100, 0));
    const fiber = Math.max(0, toNumber(record.fiber_100, 0));
    const sugar = toNullableNumber(record.sugar_100);
    const sodium = toNullableNumber(record.sodium_mg_100);
    const defaultServingG = toNumber(record.default_serving_g, 100);
    if (defaultServingG <= 0) {
      throw new Error(
        `Row ${i + 1} (${name}): invalid default_serving_g (${record.default_serving_g})`,
      );
    }

    const source = (record.source || 'seed').trim();
    if (!VALID_SOURCES.has(source)) {
      throw new Error(`Row ${i + 1} (${name}): invalid source (${source})`);
    }

    const isLiquid = String(record.is_liquid ?? 'false').toLowerCase() === 'true';
    const defaultServingLabel =
      (record.default_serving_label ?? '').trim() ||
      `${Math.round(defaultServingG)} ${isLiquid ? 'ml' : 'g'}`;

    const aliases = (record.aliases ?? '')
      .split('|')
      .map((a) => a.trim())
      .filter((a) => a.length > 0);

    const units = [];
    for (const entry of (record.units ?? '').split('|')) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx <= 0) continue;
      const unit = trimmed.slice(0, colonIdx).trim().toLowerCase();
      const grams = Number(trimmed.slice(colonIdx + 1).trim());
      if (unit && Number.isFinite(grams) && grams > 0) {
        units.push({ unit, grams });
      }
    }

    const sourceRef =
      (record.source_ref ?? '').trim() ||
      `csv:${source}:${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

    rows.push({
      food: {
        name,
        brand: (record.brand ?? '').trim() || null,
        cuisine: (record.cuisine ?? '').trim() || null,
        kcal_100: kcal,
        protein_100: protein,
        carbs_100: carbs,
        fat_100: fat,
        fiber_100: fiber,
        sugar_100: sugar !== null && sugar >= 0 ? sugar : null,
        sodium_mg_100: sodium !== null && sodium >= 0 ? sodium : null,
        is_liquid: isLiquid,
        default_serving_g: defaultServingG,
        default_serving_label: defaultServingLabel,
        source,
        source_ref: sourceRef,
        verified: source === 'seed' || source === 'usda' || source === 'off',
      },
      aliases,
      units,
    });
  }

  return rows;
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const csvArg = args.find((a) => !a.startsWith('--'));
  const csvPath = csvArg ? resolve(process.cwd(), csvArg) : DEFAULT_CSV_PATH;

  if (!existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }

  const csvText = readFileSync(csvPath, 'utf8');
  const parsedRows = parseFoodsCsv(csvText);
  console.log(`Parsed ${parsedRows.length} valid foods from ${csvPath}.`);

  if (dryRun) {
    const aliasCount = parsedRows.reduce((acc, r) => acc + r.aliases.length, 0);
    const unitCount = parsedRows.reduce((acc, r) => acc + r.units.length, 0);
    console.log(
      `Dry run passed: ${parsedRows.length} foods, ${aliasCount} aliases, ${unitCount} food_units.`,
    );
    return;
  }

  const dotenv = loadDotEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || dotenv.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || dotenv.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local',
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log('Upserting generic_units...');
  const { error: genericErr } = await supabase
    .from('generic_units')
    .upsert(GENERIC_UNITS, { onConflict: 'unit' });
  if (genericErr) {
    throw new Error(`generic_units upsert failed: ${genericErr.message}`);
  }

  const foodIdBySourceRef = new Map();
  let importedCount = 0;

  for (const batch of chunk(parsedRows, BATCH_SIZE)) {
    const foodPayload = batch.map((item) => item.food);
    const { data: upsertedFoods, error: foodErr } = await supabase
      .from('foods')
      .upsert(foodPayload, { onConflict: 'source,source_ref' })
      .select('id, source, source_ref');

    if (foodErr) {
      throw new Error(`foods upsert failed: ${foodErr.message}`);
    }

    for (const row of upsertedFoods ?? []) {
      foodIdBySourceRef.set(`${row.source}:${row.source_ref}`, row.id);
    }

    const aliasRows = [];
    const unitRows = [];

    for (const item of batch) {
      const foodId = foodIdBySourceRef.get(`${item.food.source}:${item.food.source_ref}`);
      if (!foodId) continue;

      const seenAlias = new Set();
      for (const alias of item.aliases) {
        const norm = alias.toLowerCase();
        if (seenAlias.has(norm)) continue;
        seenAlias.add(norm);
        aliasRows.push({ food_id: foodId, alias });
      }

      const seenUnit = new Set();
      for (const u of item.units) {
        if (seenUnit.has(u.unit)) continue;
        seenUnit.add(u.unit);
        unitRows.push({ food_id: foodId, unit: u.unit, grams: u.grams });
      }
    }

    if (aliasRows.length > 0) {
      const { error: aliasErr } = await supabase
        .from('food_aliases')
        .upsert(aliasRows, { onConflict: 'food_id,alias_norm', ignoreDuplicates: true });
      if (aliasErr) {
        throw new Error(`food_aliases upsert failed: ${aliasErr.message}`);
      }
    }

    if (unitRows.length > 0) {
      const { error: unitErr } = await supabase
        .from('food_units')
        .upsert(unitRows, { onConflict: 'food_id,unit' });
      if (unitErr) {
        throw new Error(`food_units upsert failed: ${unitErr.message}`);
      }
    }

    importedCount += batch.length;
    console.log(`Imported ${importedCount}/${parsedRows.length} foods...`);
  }

  console.log(`Seed complete! Upserted ${importedCount} foods.`);
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
