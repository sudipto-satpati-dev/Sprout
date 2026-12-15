import 'server-only';

import { Type, type Schema } from '@google/genai';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FoodCandidate } from '@/lib/food-engine/types';
import { normalizeText } from '@/lib/food-engine/normalize';
import { round1 } from '@/lib/nutrition';
import type { Database, Json } from '@/types/database';
import { buildAiCacheKey, readAiCache, writeAiCache } from './cache';
import {
  AiUnavailableError,
  generateStructuredJson,
  type GeminiJsonCallParams,
} from './client';
import {
  AI_TEMPERATURE_STRUCTURED,
  ALLOWED_PARSE_UNITS,
  FOOD_ESTIMATE_PROMPT_VERSION,
  FOOD_PARSE_PROMPT_VERSION,
} from './constants';
import {
  buildFoodEstimateUserPrompt,
  FOOD_ESTIMATE_SYSTEM_PROMPT,
} from './prompts/food_estimate_v1';
import {
  buildFoodParseUserPrompt,
  FOOD_PARSE_SYSTEM_PROMPT,
} from './prompts/food_parse_v1';
import { checkUserAiQuota, recordAiUsage } from './quota';
import { evaluateEstimateSanity, type SanityCheckResult } from './sanity';
import {
  aiFoodEstimateResponseSchema,
  aiFoodParseResponseSchema,
  type AiEstimateRequestItem,
  type AiFoodEstimateItem,
  type AiFoodEstimateResponse,
  type AiFoodParseResponse,
  type AiParsedFoodItem,
} from './schemas';

const FOOD_PARSE_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          phrase: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unit: {
            type: Type.STRING,
            enum: [...ALLOWED_PARSE_UNITS],
          },
          preparation: { type: Type.STRING, nullable: true },
        },
        required: ['phrase', 'quantity', 'unit', 'preparation'],
      },
    },
  },
  required: ['items'],
};

const FOOD_ESTIMATE_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          phrase: { type: Type.STRING },
          canonical_name: { type: Type.STRING },
          cuisine: { type: Type.STRING, nullable: true },
          is_liquid: { type: Type.BOOLEAN },
          kcal_100: { type: Type.NUMBER },
          protein_100: { type: Type.NUMBER },
          carbs_100: { type: Type.NUMBER },
          fat_100: { type: Type.NUMBER },
          fiber_100: { type: Type.NUMBER },
          serving_grams: { type: Type.NUMBER },
          serving_label: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
        },
        required: [
          'phrase',
          'canonical_name',
          'cuisine',
          'is_liquid',
          'kcal_100',
          'protein_100',
          'carbs_100',
          'fat_100',
          'fiber_100',
          'serving_grams',
          'serving_label',
          'confidence',
        ],
      },
    },
  },
  required: ['items'],
};

export type JsonGenerator = <T>(
  params: GeminiJsonCallParams<T>,
) => Promise<{ data: T; latencyMs: number }>;

export interface AiParseResult {
  status: 'ok' | 'quota' | 'unavailable';
  items: AiParsedFoodItem[];
  aiCalls: number;
  cacheHit: boolean;
}

export interface EstimatedFoodResult {
  candidate: FoodCandidate;
  sanity: SanityCheckResult;
}

export interface AiEstimateResult {
  status: 'ok' | 'quota' | 'unavailable';
  estimatesByIndex: Map<number, EstimatedFoodResult>;
  rejectedIndices: Set<number>;
  aiCalls: number;
  cacheHit: boolean;
}

const HOUSEHOLD_UNITS = new Set([
  'piece',
  'slice',
  'cup',
  'bowl',
  'plate',
  'glass',
  'tbsp',
  'tsp',
  'serving',
]);

function inferServingUnits(
  servingLabel: string,
  unitHint: string | null,
  servingGrams: number,
): { unit: string; grams: number }[] {
  const units = new Map<string, number>();
  const roundedGrams = Math.max(1, round1(servingGrams));

  if (unitHint && HOUSEHOLD_UNITS.has(unitHint.toLowerCase())) {
    units.set(unitHint.toLowerCase(), roundedGrams);
  }

  const labelMatch = servingLabel
    .toLowerCase()
    .match(/\b(piece|slice|cup|bowl|plate|glass|tbsp|tsp|serving)\b/);
  if (labelMatch?.[1]) {
    units.set(labelMatch[1], roundedGrams);
  }

  if (!units.has('serving')) {
    units.set('serving', roundedGrams);
  }

  return Array.from(units.entries()).map(([unit, grams]) => ({ unit, grams }));
}

async function persistAiEstimateToFoods(params: {
  adminClient: SupabaseClient<Database>;
  userId: string;
  originalPhrase: string;
  unitHint: string | null;
  estimate: AiFoodEstimateItem;
  sanity: SanityCheckResult;
}): Promise<FoodCandidate | null> {
  const { adminClient, userId, originalPhrase, unitHint, estimate, sanity } = params;
  const canonicalNorm = normalizeText(estimate.canonical_name);
  if (!canonicalNorm) return null;

  const kcal100 = Math.min(950, Math.max(0, round1(estimate.kcal_100)));
  const protein100 = Math.min(100, Math.max(0, round1(estimate.protein_100)));
  const carbs100 = Math.min(100, Math.max(0, round1(estimate.carbs_100)));
  const fat100 = Math.min(100, Math.max(0, round1(estimate.fat_100)));
  const fiber100 = Math.min(100, Math.max(0, round1(estimate.fiber_100)));
  const defaultServingG = Math.max(1, round1(estimate.serving_grams));
  const unitsToStore = inferServingUnits(
    estimate.serving_label,
    unitHint,
    defaultServingG,
  );

  // Reuse either an already-verified shared AI food or this user's own private AI draft.
  const { data: verifiedAiFood } = await adminClient
    .from('foods')
    .select(
      'id, name, brand, cuisine, kcal_100, protein_100, carbs_100, fat_100, fiber_100, is_liquid, default_serving_g, default_serving_label, source, verified, confidence',
    )
    .eq('name_norm', canonicalNorm)
    .eq('source', 'ai')
    .eq('verified', true)
    .is('brand', null)
    .is('merged_into', null)
    .maybeSingle();

  const { data: ownAiFood } = verifiedAiFood
    ? { data: null }
    : await adminClient
        .from('foods')
        .select(
          'id, name, brand, cuisine, kcal_100, protein_100, carbs_100, fat_100, fiber_100, is_liquid, default_serving_g, default_serving_label, source, verified, confidence',
        )
        .eq('name_norm', canonicalNorm)
        .eq('source', 'ai')
        .eq('created_by', userId)
        .is('brand', null)
        .is('merged_into', null)
        .maybeSingle();

  let foodRow = verifiedAiFood ?? ownAiFood;

  if (!foodRow) {
    const { data: inserted, error: insertError } = await adminClient
      .from('foods')
      .insert({
        name: estimate.canonical_name.trim(),
        brand: null,
        cuisine: estimate.cuisine ? estimate.cuisine.trim() : null,
        kcal_100: kcal100,
        protein_100: protein100,
        carbs_100: carbs100,
        fat_100: fat100,
        fiber_100: fiber100,
        is_liquid: estimate.is_liquid,
        default_serving_g: defaultServingG,
        default_serving_label: estimate.serving_label.trim(),
        source: 'ai',
        verified: false,
        confidence: sanity.adjustedConfidence,
        created_by: userId,
      })
      .select(
        'id, name, brand, cuisine, kcal_100, protein_100, carbs_100, fat_100, fiber_100, is_liquid, default_serving_g, default_serving_label, source, verified, confidence',
      )
      .single();

    if (insertError || !inserted) {
      return null;
    }
    foodRow = inserted;
  }

  // Persist aliases so subsequent lookups (e.g. exact user phrase) resolve deterministically via search_foods
  const aliasCandidates = Array.from(
    new Set(
      [originalPhrase.trim(), estimate.phrase.trim(), estimate.canonical_name.trim()]
        .map((a) => a.replace(/\s+/g, ' ').trim())
        .filter((a) => a.length >= 2 && normalizeText(a) !== canonicalNorm),
    ),
  );

  if (aliasCandidates.length > 0) {
    await adminClient.from('food_aliases').upsert(
      aliasCandidates.map((alias) => ({
        food_id: foodRow.id,
        alias,
      })),
      { onConflict: 'food_id,alias_norm', ignoreDuplicates: true },
    );
  }

  if (unitsToStore.length > 0) {
    await adminClient.from('food_units').upsert(
      unitsToStore.map((u) => ({
        food_id: foodRow.id,
        unit: u.unit,
        grams: u.grams,
      })),
      { onConflict: 'food_id,unit', ignoreDuplicates: true },
    );
  }

  // Fetch back stored units + aliases to hydrate the FoodCandidate cleanly
  const [unitsRes, aliasesRes] = await Promise.all([
    adminClient.from('food_units').select('unit, grams').eq('food_id', foodRow.id),
    adminClient.from('food_aliases').select('alias').eq('food_id', foodRow.id),
  ]);

  return {
    id: foodRow.id,
    name: foodRow.name,
    brand: foodRow.brand ?? null,
    cuisine: foodRow.cuisine ?? null,
    kcal_100: Number(foodRow.kcal_100),
    protein_100: Number(foodRow.protein_100),
    carbs_100: Number(foodRow.carbs_100),
    fat_100: Number(foodRow.fat_100),
    fiber_100: Number(foodRow.fiber_100),
    is_liquid: Boolean(foodRow.is_liquid),
    default_serving_g: Number(foodRow.default_serving_g),
    default_serving_label: foodRow.default_serving_label,
    source: foodRow.source,
    verified: Boolean(foodRow.verified),
    confidence:
      foodRow.confidence !== null && foodRow.confidence !== undefined
        ? Number(foodRow.confidence)
        : sanity.adjustedConfidence,
    units: (unitsRes.data ?? []).map((u) => ({
      unit: u.unit,
      grams: Number(u.grams),
    })),
    aliases: (aliasesRes.data ?? []).map((a) => a.alias),
  };
}

/**
 * Gemini parse-only fallback (`food_parse_v1`) for messy / low-confidence meal segments.
 * Batches all segments into one call, uses `ai_cache` + `ai_usage` quota.
 */
export async function parseMealSegmentsWithAI(params: {
  segments: string[];
  userId: string;
  timezone?: string | null;
  adminClient: SupabaseClient<Database>;
  generateJson?: JsonGenerator;
}): Promise<AiParseResult> {
  const cleanedSegments = params.segments.map((s) => s.trim()).filter(Boolean);
  if (cleanedSegments.length === 0) {
    return { status: 'ok', items: [], aiCalls: 0, cacheHit: false };
  }

  const normalizedInput = cleanedSegments.map(normalizeText).join(' | ');
  const cacheKey = buildAiCacheKey({
    feature: 'food_parse',
    promptVersion: FOOD_PARSE_PROMPT_VERSION,
    normalizedInput,
  });

  const cached = await readAiCache<AiFoodParseResponse>({
    adminClient: params.adminClient,
    key: cacheKey,
    schema: aiFoodParseResponseSchema,
  });

  if (cached) {
    await recordAiUsage({
      adminClient: params.adminClient,
      userId: params.userId,
      feature: 'food_parse',
      status: 'cache_hit',
      latencyMs: 0,
    });
    return { status: 'ok', items: cached.items, aiCalls: 0, cacheHit: true };
  }

  const quota = await checkUserAiQuota({
    adminClient: params.adminClient,
    userId: params.userId,
    timezone: params.timezone,
  });

  if (!quota.allowed) {
    await recordAiUsage({
      adminClient: params.adminClient,
      userId: params.userId,
      feature: 'food_parse',
      status: 'quota',
      latencyMs: 0,
    });
    return { status: 'quota', items: [], aiCalls: 0, cacheHit: false };
  }

  const runGenerate = params.generateJson ?? generateStructuredJson;

  try {
    const result = await runGenerate<AiFoodParseResponse>({
      feature: 'food_parse',
      systemPrompt: FOOD_PARSE_SYSTEM_PROMPT,
      userPrompt: buildFoodParseUserPrompt(cleanedSegments.join('\n')),
      responseSchema: FOOD_PARSE_GEMINI_SCHEMA,
      zodSchema: aiFoodParseResponseSchema,
      temperature: AI_TEMPERATURE_STRUCTURED,
      itemCount: cleanedSegments.length,
    });

    await Promise.all([
      recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'food_parse',
        status: 'ok',
        latencyMs: result.latencyMs,
      }),
      writeAiCache({
        adminClient: params.adminClient,
        key: cacheKey,
        feature: 'food_parse',
        response: result.data as unknown as NonNullable<Json>,
      }),
    ]);

    return {
      status: 'ok',
      items: result.data.items,
      aiCalls: 1,
      cacheHit: false,
    };
  } catch (err) {
    await recordAiUsage({
      adminClient: params.adminClient,
      userId: params.userId,
      feature: 'food_parse',
      status: 'error',
    });

    if (err instanceof AiUnavailableError) {
      return { status: 'unavailable', items: [], aiCalls: 1, cacheHit: false };
    }
    return { status: 'unavailable', items: [], aiCalls: 1, cacheHit: false };
  }
}

export interface EstimateMissInput {
  index: number;
  phrase: string;
  preparation: string | null;
  unitHint: string | null;
}

/**
 * Batched Gemini estimate fallback (`food_estimate_v1`) for DB misses.
 * Runs sanity checks (retrying once on sanity failure), persists valid AI foods
 * as `source='ai'`, `verified=false`, caches results, and counts quota.
 */
export async function estimateAndPersistFoodsWithAI(params: {
  misses: EstimateMissInput[];
  userId: string;
  timezone?: string | null;
  adminClient: SupabaseClient<Database>;
  generateJson?: JsonGenerator;
}): Promise<AiEstimateResult> {
  const estimatesByIndex = new Map<number, EstimatedFoodResult>();
  const rejectedIndices = new Set<number>();

  if (params.misses.length === 0) {
    return {
      status: 'ok',
      estimatesByIndex,
      rejectedIndices,
      aiCalls: 0,
      cacheHit: false,
    };
  }

  const requestItems: AiEstimateRequestItem[] = params.misses.map((m) => ({
    phrase: m.phrase,
    preparation: m.preparation,
    unit_hint: m.unitHint,
  }));

  const normalizedKeyInput = JSON.stringify(
    requestItems.map((r) => ({
      phrase: normalizeText(r.phrase),
      preparation: r.preparation ? normalizeText(r.preparation) : null,
      unit_hint: r.unit_hint ? normalizeText(r.unit_hint) : null,
    })),
  );

  const cacheKey = buildAiCacheKey({
    feature: 'food_estimate',
    promptVersion: FOOD_ESTIMATE_PROMPT_VERSION,
    normalizedInput: normalizedKeyInput,
  });

  const cached = await readAiCache<AiFoodEstimateResponse>({
    adminClient: params.adminClient,
    key: cacheKey,
    schema: aiFoodEstimateResponseSchema,
  });

  let rawResponse: AiFoodEstimateResponse | null = cached;
  let aiCalls = 0;
  const cacheHit = Boolean(cached);

  if (cached) {
    await recordAiUsage({
      adminClient: params.adminClient,
      userId: params.userId,
      feature: 'food_estimate',
      status: 'cache_hit',
      latencyMs: 0,
    });
  } else {
    const quota = await checkUserAiQuota({
      adminClient: params.adminClient,
      userId: params.userId,
      timezone: params.timezone,
    });

    if (!quota.allowed) {
      await recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'food_estimate',
        status: 'quota',
        latencyMs: 0,
      });
      return {
        status: 'quota',
        estimatesByIndex,
        rejectedIndices,
        aiCalls: 0,
        cacheHit: false,
      };
    }

    const runGenerate = params.generateJson ?? generateStructuredJson;

    try {
      const firstResult = await runGenerate<AiFoodEstimateResponse>({
        feature: 'food_estimate',
        systemPrompt: FOOD_ESTIMATE_SYSTEM_PROMPT,
        userPrompt: buildFoodEstimateUserPrompt(requestItems),
        responseSchema: FOOD_ESTIMATE_GEMINI_SCHEMA,
        zodSchema: aiFoodEstimateResponseSchema,
        temperature: AI_TEMPERATURE_STRUCTURED,
        itemCount: requestItems.length,
      });
      aiCalls += 1;
      rawResponse = firstResult.data;

      // Check if any item fails sanity and warrants a single retry per 05_AI_AND_FOOD_ENGINE.md §3
      const needsSanityRetry = firstResult.data.items.some(
        (item) => evaluateEstimateSanity(item).shouldRetry,
      );

      let finalLatencyMs = firstResult.latencyMs;

      if (needsSanityRetry) {
        const retryQuota = await checkUserAiQuota({
          adminClient: params.adminClient,
          userId: params.userId,
          timezone: params.timezone,
        });

        if (retryQuota.allowed) {
          try {
            const retryResult = await runGenerate<AiFoodEstimateResponse>({
              feature: 'food_estimate',
              systemPrompt: FOOD_ESTIMATE_SYSTEM_PROMPT,
              userPrompt: buildFoodEstimateUserPrompt(requestItems),
              responseSchema: FOOD_ESTIMATE_GEMINI_SCHEMA,
              zodSchema: aiFoodEstimateResponseSchema,
              temperature: AI_TEMPERATURE_STRUCTURED,
              itemCount: requestItems.length,
            });
            aiCalls += 1;
            finalLatencyMs += retryResult.latencyMs;

            // Prefer retry items individually when they have fewer hard failures or warnings
            const mergedItems = firstResult.data.items.map((orig, idx) => {
              const retried = retryResult.data.items[idx];
              if (!retried) return orig;
              const origSanity = evaluateEstimateSanity(orig);
              const retrySanity = evaluateEstimateSanity(retried);
              if (!origSanity.accepted && retrySanity.accepted) return retried;
              if (
                origSanity.accepted &&
                retrySanity.accepted &&
                retrySanity.warnings.length < origSanity.warnings.length
              ) {
                return retried;
              }
              return orig;
            });
            rawResponse = { items: mergedItems };
          } catch {
            // Keep first response on retry transport failure
          }
        }
      }

      await recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'food_estimate',
        status: 'ok',
        latencyMs: finalLatencyMs,
      });

      const hasAnyAccepted = rawResponse.items.some(
        (item) => evaluateEstimateSanity(item).accepted,
      );
      if (hasAnyAccepted) {
        await writeAiCache({
          adminClient: params.adminClient,
          key: cacheKey,
          feature: 'food_estimate',
          response: rawResponse as unknown as NonNullable<Json>,
        });
      }
    } catch {
      await recordAiUsage({
        adminClient: params.adminClient,
        userId: params.userId,
        feature: 'food_estimate',
        status: 'error',
      });
      return {
        status: 'unavailable',
        estimatesByIndex,
        rejectedIndices,
        aiCalls: Math.max(1, aiCalls),
        cacheHit: false,
      };
    }
  }

  if (!rawResponse) {
    return {
      status: 'unavailable',
      estimatesByIndex,
      rejectedIndices,
      aiCalls,
      cacheHit,
    };
  }

  // Match returned estimate items back to requested misses by normalized phrase or position
  const estimateList = rawResponse.items;
  await Promise.all(
    params.misses.map(async (miss, pos) => {
      const normPhrase = normalizeText(miss.phrase);
      const matchedEstimate =
        estimateList.find((e) => normalizeText(e.phrase) === normPhrase) ??
        estimateList[pos];

      if (!matchedEstimate) {
        rejectedIndices.add(miss.index);
        return;
      }

      const sanity = evaluateEstimateSanity(matchedEstimate);
      if (!sanity.accepted) {
        rejectedIndices.add(miss.index);
        return;
      }

      const persisted = await persistAiEstimateToFoods({
        adminClient: params.adminClient,
        userId: params.userId,
        originalPhrase: miss.phrase,
        unitHint: miss.unitHint,
        estimate: matchedEstimate,
        sanity,
      });

      if (!persisted) {
        rejectedIndices.add(miss.index);
        return;
      }

      estimatesByIndex.set(miss.index, {
        candidate: persisted,
        sanity,
      });
    }),
  );

  return {
    status: 'ok',
    estimatesByIndex,
    rejectedIndices,
    aiCalls,
    cacheHit,
  };
}
