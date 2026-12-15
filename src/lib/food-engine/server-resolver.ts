import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  estimateAndPersistFoodsWithAI,
  parseMealSegmentsWithAI,
  type AiEstimateResult,
  type AiParseResult,
  type EstimateMissInput,
} from '@/lib/ai/food-ai';
import type { AiParsedFoodItem } from '@/lib/ai/schemas';
import type { Database } from '@/types/database';
import { normalizeText, splitMealInput } from './normalize';
import { parseFoodSegment, singularizeFoodPhrase } from './parser';
import { resolveParsedSegmentWithCandidates, sumResolvedTotals } from './resolver';
import type {
  AiResolutionStatus,
  FoodCandidate,
  ParsedFoodSegment,
  ResolvedItem,
  ResolvedMeal,
} from './types';

const PARSE_LOW_CONFIDENCE_THRESHOLD = 0.6;
const MESSY_UNMATCHED_PATTERN = /\b(?:with|or|in|on|plus|along)\b/i;

function mapRpcRowToCandidate(
  row: Database['public']['Functions']['search_foods']['Returns'][number],
): FoodCandidate {
  return {
    ...row,
    brand: row.brand ?? null,
    cuisine: row.cuisine ?? null,
    kcal_100: Number(row.kcal_100),
    protein_100: Number(row.protein_100),
    carbs_100: Number(row.carbs_100),
    fat_100: Number(row.fat_100),
    fiber_100: Number(row.fiber_100),
    default_serving_g: Number(row.default_serving_g),
  };
}

async function fetchCandidatesForSegment(
  supabase: SupabaseClient<Database>,
  segment: ParsedFoodSegment,
): Promise<FoodCandidate[]> {
  if (!segment.phrase || segment.phrase.length < 2) {
    return [];
  }

  const { data, error } = await supabase.rpc('search_foods', {
    q: segment.phrase,
    lim: 8,
  });

  if (error || !data || data.length === 0) {
    const stripped = segment.phrase
      .replace(
        /\b(?:boiled|fried|grilled|roasted|steamed|cooked|raw|fresh|plain|homemade)\b/g,
        '',
      )
      .replace(/\s+/g, ' ')
      .trim();

    if (stripped.length >= 2 && stripped !== segment.phrase) {
      const retry = await supabase.rpc('search_foods', {
        q: stripped,
        lim: 8,
      });
      if (!retry.error && retry.data) {
        return retry.data.map(mapRpcRowToCandidate);
      }
    }
    return [];
  }

  return data.map(mapRpcRowToCandidate);
}

async function hydrateCandidatesForSegments(
  supabase: SupabaseClient<Database>,
  segmentCandidatesList: FoodCandidate[][],
): Promise<FoodCandidate[][]> {
  const allCandidates = segmentCandidatesList.flat();
  const allFoodIds = Array.from(new Set(allCandidates.map((c) => c.id)));
  const aiFoodIds = Array.from(
    new Set(allCandidates.filter((c) => c.source === 'ai').map((c) => c.id)),
  );

  const unitsByFoodId = new Map<string, { unit: string; grams: number }[]>();
  const aliasesByFoodId = new Map<string, string[]>();
  const confidenceByFoodId = new Map<string, number | null>();

  if (allFoodIds.length > 0) {
    const [unitsRes, aliasesRes, aiConfidenceRes] = await Promise.all([
      supabase
        .from('food_units')
        .select('food_id, unit, grams')
        .in('food_id', allFoodIds),
      supabase.from('food_aliases').select('food_id, alias').in('food_id', allFoodIds),
      aiFoodIds.length > 0
        ? supabase.from('foods').select('id, confidence').in('id', aiFoodIds)
        : Promise.resolve({ data: [] as { id: string; confidence: number | null }[] }),
    ]);

    for (const row of unitsRes.data ?? []) {
      const list = unitsByFoodId.get(row.food_id) ?? [];
      list.push({ unit: row.unit, grams: Number(row.grams) });
      unitsByFoodId.set(row.food_id, list);
    }

    for (const row of aliasesRes.data ?? []) {
      const list = aliasesByFoodId.get(row.food_id) ?? [];
      list.push(row.alias);
      aliasesByFoodId.set(row.food_id, list);
    }

    for (const row of aiConfidenceRes.data ?? []) {
      confidenceByFoodId.set(
        row.id,
        row.confidence !== null && row.confidence !== undefined
          ? Number(row.confidence)
          : null,
      );
    }
  }

  return segmentCandidatesList.map((candidates) =>
    candidates.map((candidate) => ({
      ...candidate,
      units: unitsByFoodId.get(candidate.id) ?? [],
      aliases: aliasesByFoodId.get(candidate.id) ?? [],
      confidence: confidenceByFoodId.get(candidate.id) ?? candidate.confidence ?? null,
    })),
  );
}

function toParsedSegmentFromAi(
  rawInput: string,
  item: AiParsedFoodItem,
): ParsedFoodSegment {
  const normalizedPhrase = singularizeFoodPhrase(normalizeText(item.phrase));
  const unit = item.unit === 'none' ? 'serving' : item.unit;
  return {
    raw: rawInput,
    quantity: item.quantity > 0 ? item.quantity : 1,
    unit,
    phrase: normalizedPhrase || normalizeText(item.phrase),
    explicitUnit: item.unit !== 'none' && item.unit !== 'serving',
    explicitQuantity: true,
    parseConfidence: 0.9,
    preparation: item.preparation,
  };
}

function isMessyUnmatchedSegment(segment: ParsedFoodSegment): boolean {
  const words = segment.phrase.split(/\s+/).filter(Boolean);
  return words.length >= 4 || MESSY_UNMATCHED_PATTERN.test(segment.phrase);
}

function buildAiStatusPayload(status: AiResolutionStatus): {
  ai_status: AiResolutionStatus;
  ai_error_code?: 'AI_QUOTA' | 'AI_UNAVAILABLE';
  ai_message?: string;
} {
  if (status === 'quota') {
    return {
      ai_status: 'quota',
      ai_error_code: 'AI_QUOTA',
      ai_message:
        'Daily AI limit reached — DB matches resolved, and you can enter missing items manually or search DB.',
    };
  }
  if (status === 'unavailable') {
    return {
      ai_status: 'unavailable',
      ai_error_code: 'AI_UNAVAILABLE',
      ai_message:
        'AI unavailable right now — DB matches resolved, and you can enter missing items manually.',
    };
  }
  return { ai_status: 'ok' };
}

/**
 * Deterministic-only Food Engine v1 server resolver.
 * Queries `search_foods`, `food_units`, `food_aliases`, and `generic_units` from Supabase.
 */
export async function resolveMealTextDeterministic(
  supabase: SupabaseClient<Database>,
  text: string,
): Promise<ResolvedMeal> {
  const rawSegments = splitMealInput(text);
  const parsedSegments = rawSegments
    .map(parseFoodSegment)
    .filter((seg) => seg.phrase.length > 0);

  if (parsedSegments.length === 0) {
    return {
      items: [],
      totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
      ai_calls: 0,
      ai_status: 'ok',
    };
  }

  const [genericUnitsRes, rawCandidatesList] = await Promise.all([
    supabase.from('generic_units').select('unit, grams'),
    Promise.all(parsedSegments.map((seg) => fetchCandidatesForSegment(supabase, seg))),
  ]);

  const genericUnitOverrides: Record<string, number> = {};
  for (const row of genericUnitsRes.data ?? []) {
    genericUnitOverrides[row.unit.toLowerCase()] = Number(row.grams);
  }

  const hydratedCandidates = await hydrateCandidatesForSegments(
    supabase,
    rawCandidatesList,
  );

  const items: ResolvedItem[] = parsedSegments.map((segment, index) =>
    resolveParsedSegmentWithCandidates({
      segment,
      candidates: hydratedCandidates[index] ?? [],
      genericUnitOverrides,
    }),
  );

  return {
    items,
    totals: sumResolvedTotals(items),
    ai_calls: 0,
    ai_status: 'ok',
  };
}

export interface ResolveMealWithAIParams {
  supabase: SupabaseClient<Database>;
  adminClient: SupabaseClient<Database>;
  userId: string;
  timezone?: string | null;
  text: string;
  parseWithAi?: (args: {
    segments: string[];
    userId: string;
    timezone?: string | null;
    adminClient: SupabaseClient<Database>;
  }) => Promise<AiParseResult>;
  estimateWithAi?: (args: {
    misses: EstimateMissInput[];
    userId: string;
    timezone?: string | null;
    adminClient: SupabaseClient<Database>;
  }) => Promise<AiEstimateResult>;
}

/**
 * Full Food Engine v2 pipeline (`05_AI_AND_FOOD_ENGINE.md` §1):
 * 1. Normalize & deterministic parse
 * 2. Gemini parse-only fallback for messy / low-confidence segments
 * 3. DB match (`search_foods`, aliases, units)
 * 4. Batched Gemini estimate fallback for DB misses, sanity checked & persisted as `source='ai'`
 */
export async function resolveMealTextWithAI(
  params: ResolveMealWithAIParams,
): Promise<ResolvedMeal> {
  const { supabase, adminClient, userId, timezone, text } = params;
  const runParseAi = params.parseWithAi ?? parseMealSegmentsWithAI;
  const runEstimateAi = params.estimateWithAi ?? estimateAndPersistFoodsWithAI;

  const rawSegments = splitMealInput(text);
  const initialParsed = rawSegments
    .map(parseFoodSegment)
    .filter((seg) => seg.phrase.length > 0 || seg.raw.trim().length > 0);

  if (initialParsed.length === 0) {
    return {
      items: [],
      totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
      ai_calls: 0,
      ai_status: 'ok',
    };
  }

  let aiCalls = 0;
  let aiStatus: AiResolutionStatus = 'ok';

  // [2 -> 3b] Batched Gemini PARSE-ONLY call for low-confidence segments
  const lowConfidenceIndices: number[] = [];
  initialParsed.forEach((seg, idx) => {
    if (seg.parseConfidence < PARSE_LOW_CONFIDENCE_THRESHOLD) {
      lowConfidenceIndices.push(idx);
    }
  });

  let workingSegments: { segment: ParsedFoodSegment; parsedByAi: boolean }[] =
    initialParsed.map((segment) => ({ segment, parsedByAi: false }));

  if (lowConfidenceIndices.length > 0) {
    const parseInputSegments = lowConfidenceIndices.map(
      (idx) => initialParsed[idx]?.raw ?? '',
    );
    const parseRes = await runParseAi({
      segments: parseInputSegments,
      userId,
      timezone,
      adminClient,
    });
    aiCalls += parseRes.aiCalls;
    if (parseRes.status !== 'ok') {
      aiStatus = parseRes.status;
    } else if (parseRes.items.length > 0) {
      const rebuilt: { segment: ParsedFoodSegment; parsedByAi: boolean }[] = [];
      let consumedAi = false;
      for (let i = 0; i < initialParsed.length; i++) {
        if (lowConfidenceIndices.includes(i)) {
          if (!consumedAi) {
            consumedAi = true;
            const rawCombined = parseInputSegments.join(', ');
            for (const aiItem of parseRes.items) {
              rebuilt.push({
                segment: toParsedSegmentFromAi(rawCombined, aiItem),
                parsedByAi: true,
              });
            }
          }
        } else {
          const seg = initialParsed[i];
          if (seg && seg.phrase.length > 0) {
            rebuilt.push({ segment: seg, parsedByAi: false });
          }
        }
      }
      if (rebuilt.length > 0) {
        workingSegments = rebuilt;
      }
    }
  }

  workingSegments = workingSegments.filter((entry) => entry.segment.phrase.length > 0);
  if (workingSegments.length === 0) {
    return {
      items: [],
      totals: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
      ai_calls: aiCalls,
      ...buildAiStatusPayload(aiStatus),
    };
  }

  // [3] DB match (deterministic)
  const [genericUnitsRes, rawCandidatesList] = await Promise.all([
    supabase.from('generic_units').select('unit, grams'),
    Promise.all(
      workingSegments.map((entry) => fetchCandidatesForSegment(supabase, entry.segment)),
    ),
  ]);

  const genericUnitOverrides: Record<string, number> = {};
  for (const row of genericUnitsRes.data ?? []) {
    genericUnitOverrides[row.unit.toLowerCase()] = Number(row.grams);
  }

  const hydratedCandidates = await hydrateCandidatesForSegments(
    supabase,
    rawCandidatesList,
  );

  let resolvedPairs = workingSegments.map((entry, idx) => ({
    segment: entry.segment,
    parsedByAi: entry.parsedByAi,
    item: resolveParsedSegmentWithCandidates({
      segment: entry.segment,
      candidates: hydratedCandidates[idx] ?? [],
      genericUnitOverrides,
    }),
  }));

  // If any non-AI-parsed segment missed DB and looks like a compound/messy phrase
  // (e.g. "2 rotis with dal"), run one parse-only AI pass and retry DB lookup before estimating.
  const messyMissIndices: number[] = [];
  resolvedPairs.forEach((pair, idx) => {
    if (
      pair.item.unmatched &&
      !pair.parsedByAi &&
      isMessyUnmatchedSegment(pair.segment)
    ) {
      messyMissIndices.push(idx);
    }
  });

  if (messyMissIndices.length > 0 && aiStatus === 'ok') {
    const messyRawTexts = messyMissIndices.map(
      (idx) => resolvedPairs[idx]?.segment.raw ?? '',
    );
    const retryParseRes = await runParseAi({
      segments: messyRawTexts,
      userId,
      timezone,
      adminClient,
    });
    aiCalls += retryParseRes.aiCalls;
    if (retryParseRes.status !== 'ok') {
      aiStatus = retryParseRes.status;
    } else if (retryParseRes.items.length > 0) {
      const parsedExtraSegments = retryParseRes.items
        .map((aiItem) => toParsedSegmentFromAi(messyRawTexts.join(', '), aiItem))
        .filter((seg) => seg.phrase.length > 0);

      if (parsedExtraSegments.length > 0) {
        const extraRawCandidates = await Promise.all(
          parsedExtraSegments.map((seg) => fetchCandidatesForSegment(supabase, seg)),
        );
        const extraHydrated = await hydrateCandidatesForSegments(
          supabase,
          extraRawCandidates,
        );
        const extraPairs = parsedExtraSegments.map((segment, idx) => ({
          segment,
          parsedByAi: true,
          item: resolveParsedSegmentWithCandidates({
            segment,
            candidates: extraHydrated[idx] ?? [],
            genericUnitOverrides,
          }),
        }));

        const nextPairs: typeof resolvedPairs = [];
        let insertedExtra = false;
        for (let i = 0; i < resolvedPairs.length; i++) {
          if (messyMissIndices.includes(i)) {
            if (!insertedExtra) {
              insertedExtra = true;
              nextPairs.push(...extraPairs);
            }
          } else {
            const pair = resolvedPairs[i];
            if (pair) nextPairs.push(pair);
          }
        }
        resolvedPairs = nextPairs;
      }
    }
  }

  // [6] Batched Gemini ESTIMATE call for all remaining DB misses
  const misses: EstimateMissInput[] = [];
  resolvedPairs.forEach((pair, idx) => {
    if (pair.item.unmatched) {
      misses.push({
        index: idx,
        phrase: pair.segment.phrase,
        preparation: pair.segment.preparation ?? null,
        unitHint: pair.segment.explicitUnit
          ? pair.segment.unit
          : pair.segment.unit === 'piece'
            ? 'piece'
            : null,
      });
    }
  });

  if (misses.length > 0 && aiStatus === 'ok') {
    const estimateRes = await runEstimateAi({
      misses,
      userId,
      timezone,
      adminClient,
    });
    aiCalls += estimateRes.aiCalls;

    if (estimateRes.status !== 'ok') {
      aiStatus = estimateRes.status;
    } else {
      resolvedPairs = resolvedPairs.map((pair, idx) => {
        const estimated = estimateRes.estimatesByIndex.get(idx);
        if (estimated) {
          const baseResolved = resolveParsedSegmentWithCandidates({
            segment: pair.segment,
            candidates: [estimated.candidate],
            genericUnitOverrides,
          });

          const mergedAssumptions = Array.from(
            new Set([...baseResolved.assumptions, ...estimated.sanity.warnings]),
          );

          return {
            ...pair,
            item: {
              ...baseResolved,
              source: 'ai',
              match_confidence: estimated.sanity.adjustedConfidence,
              low_confidence: estimated.sanity.lowConfidence,
              needs_confirmation: estimated.sanity.lowConfidence,
              food_verified: false,
              assumptions: mergedAssumptions,
            },
          };
        }

        if (estimateRes.rejectedIndices.has(idx)) {
          return {
            ...pair,
            item: {
              ...pair.item,
              assumptions: [
                'Could not verify nutrition automatically — enter values manually or search DB',
              ],
            },
          };
        }

        return pair;
      });
    }
  }

  const items = resolvedPairs.map((pair) => pair.item);

  return {
    items,
    totals: sumResolvedTotals(items),
    ai_calls: aiCalls,
    ...buildAiStatusPayload(aiStatus),
  };
}
