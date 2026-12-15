import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  aiFoodEstimateResponseSchema,
  aiFoodParseResponseSchema,
  FOOD_ESTIMATE_PROMPT_VERSION,
  FOOD_PARSE_PROMPT_VERSION,
} from '@/lib/ai';
import { buildAiCacheKey, isCacheEntryFresh } from '@/lib/ai/cache';
import { estimateAndPersistFoodsWithAI, parseMealSegmentsWithAI } from '@/lib/ai/food-ai';
import { getLocalDayStartUtcIso } from '@/lib/ai/quota';
import { resolveMealTextWithAI } from '@/lib/food-engine/server-resolver';
import type { Database } from '@/types/database';

interface MockFoodRow {
  id: string;
  name: string;
  name_norm: string;
  brand: string | null;
  cuisine: string | null;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number;
  is_liquid: boolean;
  default_serving_g: number;
  default_serving_label: string;
  source: 'seed' | 'user' | 'ai' | 'off' | 'usda';
  verified: boolean;
  confidence: number | null;
  created_by: string | null;
  merged_into: string | null;
}

function createInMemorySupabaseMock(initialFoods: MockFoodRow[] = []) {
  const foods: MockFoodRow[] = [...initialFoods];
  const foodAliases: { food_id: string; alias: string; alias_norm: string }[] = [];
  const foodUnits: { food_id: string; unit: string; grams: number }[] = [
    ...initialFoods.map((f) => ({
      food_id: f.id,
      unit: 'piece',
      grams: f.default_serving_g,
    })),
  ];
  const aiCache = new Map<
    string,
    { key: string; feature: string; response: unknown; created_at: string }
  >();
  const aiUsage: {
    user_id: string;
    feature: string;
    status: string;
    latency_ms: number | null;
    created_at: string;
  }[] = [];

  const mock = {
    _state: { foods, foodAliases, foodUnits, aiCache, aiUsage },

    rpc: async (fn: string, args: { q: string; lim?: number }) => {
      if (fn !== 'search_foods') return { data: [], error: null };
      const norm = args.q.trim().toLowerCase();
      const matched = foods.filter((f) => {
        if (f.merged_into) return false;
        if (f.name_norm.includes(norm) || norm.includes(f.name_norm)) return true;
        return foodAliases.some((a) => a.food_id === f.id && a.alias_norm.includes(norm));
      });
      return {
        data: matched.slice(0, args.lim ?? 15).map((f) => ({
          ...f,
          score: f.name_norm === norm ? 1 : 0.9,
        })),
        error: null,
      };
    },

    from: (table: string) => {
      const filters: { col: string; op: string; val: unknown }[] = [];
      let selectedCols = '*';
      let selectOptions: { count?: string; head?: boolean } | undefined;

      const executeSelect = () => {
        if (table === 'generic_units') {
          return {
            data: [
              { unit: 'bowl', grams: 250 },
              { unit: 'cup', grams: 240 },
              { unit: 'tbsp', grams: 15 },
            ],
            error: null,
          };
        }

        if (table === 'food_units') {
          const rows = foodUnits.filter((row) =>
            filters.every((f) => {
              if (f.op === 'eq') return row[f.col as keyof typeof row] === f.val;
              if (f.op === 'in') {
                return (f.val as unknown[]).includes(row[f.col as keyof typeof row]);
              }
              return true;
            }),
          );
          return { data: rows, error: null };
        }

        if (table === 'food_aliases') {
          const rows = foodAliases.filter((row) =>
            filters.every((f) => {
              if (f.op === 'eq') return row[f.col as keyof typeof row] === f.val;
              if (f.op === 'in') {
                return (f.val as unknown[]).includes(row[f.col as keyof typeof row]);
              }
              return true;
            }),
          );
          return { data: rows, error: null };
        }

        if (table === 'foods') {
          const rows = foods.filter((row) =>
            filters.every((f) => {
              const v = row[f.col as keyof MockFoodRow];
              if (f.op === 'eq') return v === f.val;
              if (f.op === 'is') return v === f.val;
              if (f.op === 'in') return (f.val as unknown[]).includes(v);
              return true;
            }),
          );
          return { data: rows, error: null };
        }

        if (table === 'ai_cache') {
          const rows = Array.from(aiCache.values()).filter((row) =>
            filters.every((f) => row[f.col as keyof typeof row] === f.val),
          );
          return { data: rows, error: null };
        }

        if (table === 'ai_usage') {
          const rows = aiUsage.filter((row) =>
            filters.every((f) => {
              const v = row[f.col as keyof typeof row];
              if (f.op === 'eq') return v === f.val;
              if (f.op === 'in') return (f.val as unknown[]).includes(v);
              if (f.op === 'gte') return String(v) >= String(f.val);
              return true;
            }),
          );
          if (selectOptions?.head && selectOptions.count === 'exact') {
            return { data: null, count: rows.length, error: null };
          }
          return { data: rows, count: rows.length, error: null };
        }

        return { data: [], error: null };
      };

      const builder = {
        select: (cols = '*', opts?: { count?: string; head?: boolean }) => {
          selectedCols = cols;
          selectOptions = opts;
          return builder;
        },
        eq: (col: string, val: unknown) => {
          filters.push({ col, op: 'eq', val });
          return builder;
        },
        is: (col: string, val: unknown) => {
          filters.push({ col, op: 'is', val });
          return builder;
        },
        in: (col: string, val: unknown[]) => {
          filters.push({ col, op: 'in', val });
          return builder;
        },
        gte: (col: string, val: unknown) => {
          filters.push({ col, op: 'gte', val });
          return builder;
        },
        maybeSingle: async () => {
          const res = executeSelect();
          const row = Array.isArray(res.data) ? (res.data[0] ?? null) : null;
          return { data: row, error: null };
        },
        then: (
          onFulfilled?: (v: unknown) => unknown,
          onRejected?: (r: unknown) => unknown,
        ) => Promise.resolve(executeSelect()).then(onFulfilled, onRejected),

        insert: (payload: Record<string, unknown> | Record<string, unknown>[]) => {
          const rows = Array.isArray(payload) ? payload : [payload];
          const inserted: Record<string, unknown>[] = [];

          for (const row of rows) {
            if (table === 'foods') {
              const id = `ai-food-${foods.length + 1}`;
              const created: MockFoodRow = {
                id,
                name: String(row.name),
                name_norm: String(row.name).toLowerCase(),
                brand: (row.brand as string | null) ?? null,
                cuisine: (row.cuisine as string | null) ?? null,
                kcal_100: Number(row.kcal_100),
                protein_100: Number(row.protein_100 ?? 0),
                carbs_100: Number(row.carbs_100 ?? 0),
                fat_100: Number(row.fat_100 ?? 0),
                fiber_100: Number(row.fiber_100 ?? 0),
                is_liquid: Boolean(row.is_liquid),
                default_serving_g: Number(row.default_serving_g ?? 100),
                default_serving_label: String(row.default_serving_label ?? '100 g'),
                source: (row.source as MockFoodRow['source']) ?? 'ai',
                verified: Boolean(row.verified),
                confidence:
                  row.confidence !== undefined && row.confidence !== null
                    ? Number(row.confidence)
                    : null,
                created_by: (row.created_by as string | null) ?? null,
                merged_into: null,
              };
              foods.push(created);
              inserted.push(created as unknown as Record<string, unknown>);
            } else if (table === 'ai_usage') {
              const created = {
                user_id: String(row.user_id),
                feature: String(row.feature),
                status: String(row.status),
                latency_ms: (row.latency_ms as number | null) ?? null,
                created_at: new Date().toISOString(),
              };
              aiUsage.push(created);
              inserted.push(created);
            }
          }

          return {
            select: () => ({
              single: async () => ({ data: inserted[0] ?? null, error: null }),
            }),
            then: (onFulfilled?: (v: unknown) => unknown) =>
              Promise.resolve({ data: inserted, error: null }).then(onFulfilled),
          };
        },

        upsert: async (payload: Record<string, unknown> | Record<string, unknown>[]) => {
          const rows = Array.isArray(payload) ? payload : [payload];
          for (const row of rows) {
            if (table === 'ai_cache') {
              aiCache.set(String(row.key), {
                key: String(row.key),
                feature: String(row.feature),
                response: row.response,
                created_at: String(row.created_at ?? new Date().toISOString()),
              });
            } else if (table === 'food_aliases') {
              const aliasNorm = String(row.alias).toLowerCase();
              const exists = foodAliases.some(
                (a) => a.food_id === row.food_id && a.alias_norm === aliasNorm,
              );
              if (!exists) {
                foodAliases.push({
                  food_id: String(row.food_id),
                  alias: String(row.alias),
                  alias_norm: aliasNorm,
                });
              }
            } else if (table === 'food_units') {
              const exists = foodUnits.some(
                (u) => u.food_id === row.food_id && u.unit === row.unit,
              );
              if (!exists) {
                foodUnits.push({
                  food_id: String(row.food_id),
                  unit: String(row.unit),
                  grams: Number(row.grams),
                });
              }
            }
          }
          void selectedCols;
          return { data: rows, error: null };
        },
      };

      return builder;
    },
  };

  return mock as unknown as SupabaseClient<Database> & {
    _state: {
      foods: MockFoodRow[];
      foodAliases: { food_id: string; alias: string; alias_norm: string }[];
      foodUnits: { food_id: string; unit: string; grams: number }[];
      aiCache: Map<
        string,
        { key: string; feature: string; response: unknown; created_at: string }
      >;
      aiUsage: {
        user_id: string;
        feature: string;
        status: string;
        latency_ms: number | null;
        created_at: string;
      }[];
    };
  };
}

describe('AI schemas, cache, quota, and food pipeline', () => {
  it('validates food_parse_v1 and food_estimate_v1 Zod schemas', () => {
    const goodParse = aiFoodParseResponseSchema.safeParse({
      items: [{ phrase: 'sattu paratha', quantity: 2, unit: 'piece', preparation: null }],
    });
    expect(goodParse.success).toBe(true);

    const badParse = aiFoodParseResponseSchema.safeParse({
      items: [{ phrase: 'roti', quantity: -1, unit: 'bucket', preparation: null }],
    });
    expect(badParse.success).toBe(false);

    const goodEst = aiFoodEstimateResponseSchema.safeParse({
      items: [
        {
          phrase: 'sattu paratha',
          canonical_name: 'Sattu paratha',
          cuisine: 'Indian',
          is_liquid: false,
          kcal_100: 270,
          protein_100: 10.5,
          carbs_100: 38,
          fat_100: 8.5,
          fiber_100: 5,
          serving_grams: 90,
          serving_label: '1 piece (90 g)',
          confidence: 0.84,
        },
      ],
    });
    expect(goodEst.success).toBe(true);
  });

  it('produces deterministic cache keys and respects 30-day TTL', () => {
    const k1 = buildAiCacheKey({
      feature: 'food_estimate',
      promptVersion: FOOD_ESTIMATE_PROMPT_VERSION,
      normalizedInput: 'sattu paratha',
    });
    const k2 = buildAiCacheKey({
      feature: 'food_estimate',
      promptVersion: FOOD_ESTIMATE_PROMPT_VERSION,
      normalizedInput: 'sattu paratha',
    });
    const k3 = buildAiCacheKey({
      feature: 'food_parse',
      promptVersion: FOOD_PARSE_PROMPT_VERSION,
      normalizedInput: 'sattu paratha',
    });
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).toHaveLength(64);

    const now = Date.UTC(2026, 11, 16, 12, 0, 0);
    expect(isCacheEntryFresh(new Date(now - 5 * 86400_000).toISOString(), now)).toBe(
      true,
    );
    expect(isCacheEntryFresh(new Date(now - 35 * 86400_000).toISOString(), now)).toBe(
      false,
    );
  });

  it('computes user local day start UTC ISO accurately across timezones', () => {
    // 2026-12-16T03:00:00+05:30 is 2026-12-15T21:30:00Z; local midnight is 2026-12-15T18:30:00.000Z
    const now = new Date('2026-12-15T21:30:00.000Z');
    const startUtc = getLocalDayStartUtcIso('Asia/Kolkata', now);
    expect(startUtc).toBe('2026-12-15T18:30:00.000Z');
  });

  it('resolves unknown food ("sattu paratha") via AI once, persists source=ai/verified=false, and hits DB on second lookup with 0 AI calls', async () => {
    const db = createInMemorySupabaseMock([
      {
        id: 'seed-roti',
        name: 'Whole wheat roti',
        name_norm: 'whole wheat roti',
        brand: 'Homemade',
        cuisine: 'Indian',
        kcal_100: 297,
        protein_100: 9.8,
        carbs_100: 55.8,
        fat_100: 3.7,
        fiber_100: 8.2,
        is_liquid: false,
        default_serving_g: 40,
        default_serving_label: '1 piece (40 g)',
        source: 'seed',
        verified: true,
        confidence: null,
        created_by: null,
        merged_into: null,
      },
    ]);

    const generateJsonMock = vi.fn(async () => ({
      latencyMs: 320,
      data: {
        items: [
          {
            phrase: 'sattu paratha',
            canonical_name: 'Sattu paratha',
            cuisine: 'Indian',
            is_liquid: false,
            kcal_100: 270,
            protein_100: 10.5,
            carbs_100: 38,
            fat_100: 8.5,
            fiber_100: 5.2,
            serving_grams: 90,
            serving_label: '1 piece (90 g)',
            confidence: 0.84,
          },
        ],
      },
    }));

    // 1st lookup: "2 sattu paratha" -> DB miss -> Gemini estimate -> persisted as source='ai', verified=false
    const first = await resolveMealTextWithAI({
      supabase: db,
      adminClient: db,
      userId: 'user-1',
      timezone: 'UTC',
      text: '2 sattu paratha',
      estimateWithAi: (args) =>
        estimateAndPersistFoodsWithAI({
          ...args,
          generateJson: generateJsonMock as never,
        }),
    });

    expect(first.ai_calls).toBe(1);
    expect(first.ai_status).toBe('ok');
    expect(first.items).toHaveLength(1);
    expect(first.items[0]?.name).toBe('Sattu paratha');
    expect(first.items[0]?.source).toBe('ai');
    expect(first.items[0]?.grams).toBe(180);
    expect(first.items[0]?.kcal).toBe(486);
    expect(first.items[0]?.low_confidence).toBe(false);

    // Check DB persistence
    const savedFood = db._state.foods.find((f) => f.name === 'Sattu paratha');
    expect(savedFood).toBeDefined();
    expect(savedFood?.source).toBe('ai');
    expect(savedFood?.verified).toBe(false);
    expect(savedFood?.confidence).toBe(0.84);

    // 2nd lookup: "2 sattu paratha" -> DB hit with ZERO AI calls!
    const second = await resolveMealTextWithAI({
      supabase: db,
      adminClient: db,
      userId: 'user-1',
      timezone: 'UTC',
      text: '2 sattu paratha',
      estimateWithAi: (args) =>
        estimateAndPersistFoodsWithAI({
          ...args,
          generateJson: generateJsonMock as never,
        }),
    });

    expect(generateJsonMock).toHaveBeenCalledTimes(1);
    expect(second.ai_calls).toBe(0);
    expect(second.items[0]?.name).toBe('Sattu paratha');
    expect(second.items[0]?.source).toBe('ai');
    expect(second.items[0]?.food_verified).toBe(false);
    expect(second.items[0]?.grams).toBe(180);
    expect(second.items[0]?.kcal).toBe(486);
  });

  it('uses parse fallback for messy text and then matches DB with zero estimate calls', async () => {
    const db = createInMemorySupabaseMock([
      {
        id: 'seed-roti',
        name: 'Whole wheat roti',
        name_norm: 'whole wheat roti',
        brand: 'Homemade',
        cuisine: 'Indian',
        kcal_100: 297,
        protein_100: 9.8,
        carbs_100: 55.8,
        fat_100: 3.7,
        fiber_100: 8.2,
        is_liquid: false,
        default_serving_g: 40,
        default_serving_label: '1 piece (40 g)',
        source: 'seed',
        verified: true,
        confidence: null,
        created_by: null,
        merged_into: null,
      },
    ]);
    db._state.foodAliases.push({
      food_id: 'seed-roti',
      alias: 'roti',
      alias_norm: 'roti',
    });

    const parseMock = vi.fn(async () => ({
      latencyMs: 180,
      data: {
        items: [
          { phrase: 'roti', quantity: 2, unit: 'piece' as const, preparation: null },
        ],
      },
    }));
    const estimateMock = vi.fn();

    const resolved = await resolveMealTextWithAI({
      supabase: db,
      adminClient: db,
      userId: 'user-1',
      timezone: 'UTC',
      text: 'I had two whole wheat rotis for lunch today',
      parseWithAi: (args) =>
        parseMealSegmentsWithAI({
          ...args,
          generateJson: parseMock as never,
        }),
      estimateWithAi: estimateMock as never,
    });

    expect(parseMock).toHaveBeenCalledTimes(1);
    expect(estimateMock).not.toHaveBeenCalled();
    expect(resolved.ai_calls).toBe(1);
    expect(resolved.items[0]?.source).toBe('db');
    expect(resolved.items[0]?.name).toBe('Whole wheat roti');
    expect(resolved.items[0]?.grams).toBe(80);
  });

  it('enforces daily quota and degrades gracefully with DB items preserved', async () => {
    const db = createInMemorySupabaseMock([
      {
        id: 'seed-roti',
        name: 'Whole wheat roti',
        name_norm: 'whole wheat roti',
        brand: 'Homemade',
        cuisine: 'Indian',
        kcal_100: 297,
        protein_100: 9.8,
        carbs_100: 55.8,
        fat_100: 3.7,
        fiber_100: 8.2,
        is_liquid: false,
        default_serving_g: 40,
        default_serving_label: '1 piece (40 g)',
        source: 'seed',
        verified: true,
        confidence: null,
        created_by: null,
        merged_into: null,
      },
    ]);
    db._state.foodAliases.push({
      food_id: 'seed-roti',
      alias: 'roti',
      alias_norm: 'roti',
    });

    // Exhaust quota (30 ok calls today)
    for (let i = 0; i < 30; i++) {
      db._state.aiUsage.push({
        user_id: 'user-1',
        feature: 'food_estimate',
        status: 'ok',
        latency_ms: 200,
        created_at: new Date().toISOString(),
      });
    }

    const generateMock = vi.fn();

    const resolved = await resolveMealTextWithAI({
      supabase: db,
      adminClient: db,
      userId: 'user-1',
      timezone: 'UTC',
      text: '2 roti, sattu paratha',
      estimateWithAi: (args) =>
        estimateAndPersistFoodsWithAI({
          ...args,
          generateJson: generateMock as never,
        }),
    });

    expect(generateMock).not.toHaveBeenCalled();
    expect(resolved.ai_calls).toBe(0);
    expect(resolved.ai_status).toBe('quota');
    expect(resolved.ai_error_code).toBe('AI_QUOTA');
    expect(resolved.items).toHaveLength(2);
    expect(resolved.items[0]?.source).toBe('db');
    expect(resolved.items[0]?.name).toBe('Whole wheat roti');
    expect(resolved.items[1]?.source).toBe('manual');
    expect(resolved.items[1]?.unmatched).toBe(true);
  });

  it('retries once on sanity failure and degrades gracefully if AI throws', async () => {
    const db = createInMemorySupabaseMock();

    // 1. Sanity retry succeeds on second attempt
    let callNum = 0;
    const retryGenerator = vi.fn(async () => {
      callNum += 1;
      if (callNum === 1) {
        return {
          latencyMs: 150,
          data: {
            items: [
              {
                phrase: 'sattu paratha',
                canonical_name: 'Sattu paratha',
                cuisine: 'Indian',
                is_liquid: false,
                kcal_100: 940, // Fails sanity (> 900)
                protein_100: 10,
                carbs_100: 38,
                fat_100: 8,
                fiber_100: 4,
                serving_grams: 90,
                serving_label: '1 piece (90 g)',
                confidence: 0.8,
              },
            ],
          },
        };
      }
      return {
        latencyMs: 160,
        data: {
          items: [
            {
              phrase: 'sattu paratha',
              canonical_name: 'Sattu paratha',
              cuisine: 'Indian',
              is_liquid: false,
              kcal_100: 270,
              protein_100: 10.5,
              carbs_100: 38,
              fat_100: 8.5,
              fiber_100: 5,
              serving_grams: 90,
              serving_label: '1 piece (90 g)',
              confidence: 0.82,
            },
          ],
        },
      };
    });

    const retried = await estimateAndPersistFoodsWithAI({
      misses: [
        { index: 0, phrase: 'sattu paratha', preparation: null, unitHint: 'piece' },
      ],
      userId: 'user-1',
      timezone: 'UTC',
      adminClient: db,
      generateJson: retryGenerator as never,
    });

    expect(retryGenerator).toHaveBeenCalledTimes(2);
    expect(retried.status).toBe('ok');
    expect(retried.estimatesByIndex.get(0)?.candidate.kcal_100).toBe(270);

    // 2. Graceful unavailability when Gemini fails
    const db2 = createInMemorySupabaseMock();
    const failingGenerator = vi.fn(async () => {
      throw new Error('Service unavailable');
    });

    const failed = await resolveMealTextWithAI({
      supabase: db2,
      adminClient: db2,
      userId: 'user-1',
      timezone: 'UTC',
      text: 'mysterious dish',
      estimateWithAi: (args) =>
        estimateAndPersistFoodsWithAI({
          ...args,
          generateJson: failingGenerator as never,
        }),
    });

    expect(failed.ai_status).toBe('unavailable');
    expect(failed.ai_error_code).toBe('AI_UNAVAILABLE');
    expect(failed.items[0]?.source).toBe('manual');
    expect(failed.items[0]?.unmatched).toBe(true);
  });
});
