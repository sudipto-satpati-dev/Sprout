import { AI_LOW_CONFIDENCE_THRESHOLD } from '@/lib/ai/constants';
import { computeMacrosForGrams, round1 } from '@/lib/nutrition';
import {
  MATCH_CONFIDENT_THRESHOLD,
  MATCH_MAYBE_THRESHOLD,
  rankCandidates,
} from './matcher';
import { splitMealInput } from './normalize';
import { parseFoodSegment } from './parser';
import type {
  FoodCandidate,
  ParsedFoodSegment,
  ResolvedAlternative,
  ResolvedItem,
  ResolvedMeal,
  ResolvedMealTotals,
} from './types';
import { resolveGramsForUnit } from './units';

function toAlternative(
  candidate: FoodCandidate,
  genericUnitOverrides?: Record<string, number>,
): ResolvedAlternative {
  const unitInfo = resolveGramsForUnit({
    quantity: 1,
    unit: 'serving',
    foodUnits: candidate.units ?? [],
    defaultServingG: candidate.default_serving_g,
    isLiquid: candidate.is_liquid,
    genericUnitOverrides,
  });

  return {
    food_id: candidate.id,
    name: candidate.name,
    kcal_100: Number(candidate.kcal_100),
    protein_100: Number(candidate.protein_100),
    carbs_100: Number(candidate.carbs_100),
    fat_100: Number(candidate.fat_100),
    fiber_100: Number(candidate.fiber_100),
    is_liquid: Boolean(candidate.is_liquid),
    default_serving_g: Number(candidate.default_serving_g),
    default_serving_label: candidate.default_serving_label,
    verified: Boolean(candidate.verified),
    available_units: unitInfo.availableUnits,
  };
}

export function sumResolvedTotals(items: ResolvedItem[]): ResolvedMealTotals {
  let kcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let fiber = 0;

  for (const item of items) {
    kcal += item.kcal;
    protein += item.protein_g;
    carbs += item.carbs_g;
    fat += item.fat_g;
    fiber += item.fiber_g;
  }

  return {
    kcal: round1(kcal),
    protein_g: round1(protein),
    carbs_g: round1(carbs),
    fat_g: round1(fat),
    fiber_g: round1(fiber),
  };
}

/**
 * Pure deterministic meal resolution given pre-fetched candidates per parsed segment.
 * Used both by the server API route and unit tests.
 */
export function resolveParsedSegmentWithCandidates(params: {
  segment: ParsedFoodSegment;
  candidates: FoodCandidate[];
  genericUnitOverrides?: Record<string, number>;
}): ResolvedItem {
  const { segment, candidates, genericUnitOverrides } = params;
  const ranked = rankCandidates(segment.phrase, candidates, 4);
  const top = ranked[0];

  if (!top || top.score < MATCH_MAYBE_THRESHOLD) {
    const unitInfo = resolveGramsForUnit({
      quantity: segment.quantity,
      unit: segment.unit,
      foodUnits: [],
      defaultServingG: 100,
      genericUnitOverrides,
      explicitUnit: segment.explicitUnit,
      phraseLabel: segment.phrase || segment.raw,
    });

    return {
      input: segment.raw,
      food_id: null,
      name: segment.phrase
        ? segment.phrase.charAt(0).toUpperCase() + segment.phrase.slice(1)
        : segment.raw,
      quantity: segment.quantity,
      unit: unitInfo.unit,
      grams: unitInfo.totalGrams,
      grams_per_unit: unitInfo.gramsPerUnit,
      kcal: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      fiber_g: 0,
      kcal_100: 0,
      protein_100: 0,
      carbs_100: 0,
      fat_100: 0,
      fiber_100: 0,
      source: 'manual',
      match_confidence: 0,
      needs_confirmation: true,
      unmatched: true,
      unit_assumed: unitInfo.assumed,
      alternatives: [],
      available_units: unitInfo.availableUnits,
      assumptions: ['Not found in database yet — enter calories or search DB'],
    };
  }

  const matched = top.candidate;
  const isUnverifiedAiFood = matched.source === 'ai' && !matched.verified;
  const itemSource: 'db' | 'ai' = isUnverifiedAiFood ? 'ai' : 'db';
  const storedConfidence =
    matched.confidence !== null && matched.confidence !== undefined
      ? Number(matched.confidence)
      : null;
  const isLowConfidenceAi =
    isUnverifiedAiFood &&
    storedConfidence !== null &&
    storedConfidence < AI_LOW_CONFIDENCE_THRESHOLD;

  const unitInfo = resolveGramsForUnit({
    quantity: segment.quantity,
    unit: segment.unit,
    foodUnits: matched.units ?? [],
    defaultServingG: matched.default_serving_g,
    isLiquid: matched.is_liquid,
    genericUnitOverrides,
    explicitUnit: segment.explicitUnit,
    phraseLabel: segment.phrase || matched.name,
  });

  const macros = computeMacrosForGrams(
    {
      kcal_100: Number(matched.kcal_100),
      protein_100: Number(matched.protein_100),
      carbs_100: Number(matched.carbs_100),
      fat_100: Number(matched.fat_100),
      fiber_100: Number(matched.fiber_100),
    },
    unitInfo.totalGrams,
  );

  const needsConfirmation = top.score < MATCH_CONFIDENT_THRESHOLD || isLowConfidenceAi;
  const alternatives = ranked
    .slice(1, 4)
    .map((r) => toAlternative(r.candidate, genericUnitOverrides));

  const assumptions: string[] = [];
  if (unitInfo.assumptionNote) {
    assumptions.push(unitInfo.assumptionNote);
  }
  if (isUnverifiedAiFood) {
    assumptions.push(
      isLowConfidenceAi
        ? 'Rough estimate, please check'
        : 'Estimated via AI and saved to database',
    );
  }
  if (top.score < MATCH_CONFIDENT_THRESHOLD) {
    assumptions.push('Check match — similar options available');
  }

  return {
    input: segment.raw,
    food_id: matched.id,
    name: matched.name,
    quantity: segment.quantity,
    unit: unitInfo.unit,
    grams: macros.grams,
    grams_per_unit: unitInfo.gramsPerUnit,
    kcal: macros.kcal,
    protein_g: macros.protein_g,
    carbs_g: macros.carbs_g,
    fat_g: macros.fat_g,
    fiber_g: macros.fiber_g,
    kcal_100: Number(matched.kcal_100),
    protein_100: Number(matched.protein_100),
    carbs_100: Number(matched.carbs_100),
    fat_100: Number(matched.fat_100),
    fiber_100: Number(matched.fiber_100),
    source: itemSource,
    match_confidence:
      isUnverifiedAiFood && storedConfidence !== null
        ? Math.min(top.score, storedConfidence)
        : top.score,
    needs_confirmation: needsConfirmation,
    unmatched: false,
    unit_assumed: unitInfo.assumed,
    low_confidence: isLowConfidenceAi,
    food_verified: Boolean(matched.verified),
    alternatives,
    available_units: unitInfo.availableUnits,
    assumptions,
  };
}

/**
 * Pure deterministic meal resolution against an in-memory catalog of foods.
 * Ideal for unit testing the entire pipeline deterministically.
 */
export function resolveMealAgainstCatalog(
  text: string,
  catalog: FoodCandidate[],
  genericUnitOverrides?: Record<string, number>,
): ResolvedMeal {
  const segments = splitMealInput(text);
  const items: ResolvedItem[] = [];

  for (const rawSegment of segments) {
    const parsed = parseFoodSegment(rawSegment);
    if (!parsed.phrase) continue;
    items.push(
      resolveParsedSegmentWithCandidates({
        segment: parsed,
        candidates: catalog,
        genericUnitOverrides,
      }),
    );
  }

  return {
    items,
    totals: sumResolvedTotals(items),
    ai_calls: 0,
  };
}
