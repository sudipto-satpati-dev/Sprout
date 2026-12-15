import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { splitMealInput } from './normalize';
import { parseFoodSegment } from './parser';
import { resolveParsedSegmentWithCandidates, sumResolvedTotals } from './resolver';
import type {
  FoodCandidate,
  ParsedFoodSegment,
  ResolvedItem,
  ResolvedMeal,
} from './types';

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
    // Retry with stripped common preparation adjectives if full phrase missed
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
        return retry.data.map((row) => ({
          ...row,
          brand: row.brand ?? null,
          cuisine: row.cuisine ?? null,
          kcal_100: Number(row.kcal_100),
          protein_100: Number(row.protein_100),
          carbs_100: Number(row.carbs_100),
          fat_100: Number(row.fat_100),
          fiber_100: Number(row.fiber_100),
          default_serving_g: Number(row.default_serving_g),
        }));
      }
    }
    return [];
  }

  return data.map((row) => ({
    ...row,
    brand: row.brand ?? null,
    cuisine: row.cuisine ?? null,
    kcal_100: Number(row.kcal_100),
    protein_100: Number(row.protein_100),
    carbs_100: Number(row.carbs_100),
    fat_100: Number(row.fat_100),
    fiber_100: Number(row.fiber_100),
    default_serving_g: Number(row.default_serving_g),
  }));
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
    };
  }

  const [genericUnitsRes, segmentCandidatesList] = await Promise.all([
    supabase.from('generic_units').select('unit, grams'),
    Promise.all(parsedSegments.map((seg) => fetchCandidatesForSegment(supabase, seg))),
  ]);

  const genericUnitOverrides: Record<string, number> = {};
  for (const row of genericUnitsRes.data ?? []) {
    genericUnitOverrides[row.unit.toLowerCase()] = Number(row.grams);
  }

  const allFoodIds = Array.from(
    new Set(segmentCandidatesList.flat().map((candidate) => candidate.id)),
  );

  const unitsByFoodId = new Map<string, { unit: string; grams: number }[]>();
  const aliasesByFoodId = new Map<string, string[]>();

  if (allFoodIds.length > 0) {
    const [unitsRes, aliasesRes] = await Promise.all([
      supabase
        .from('food_units')
        .select('food_id, unit, grams')
        .in('food_id', allFoodIds),
      supabase.from('food_aliases').select('food_id, alias').in('food_id', allFoodIds),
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
  }

  const items: ResolvedItem[] = parsedSegments.map((segment, index) => {
    const candidates = (segmentCandidatesList[index] ?? []).map((candidate) => ({
      ...candidate,
      units: unitsByFoodId.get(candidate.id) ?? [],
      aliases: aliasesByFoodId.get(candidate.id) ?? [],
    }));

    return resolveParsedSegmentWithCandidates({
      segment,
      candidates,
      genericUnitOverrides,
    });
  });

  return {
    items,
    totals: sumResolvedTotals(items),
    ai_calls: 0,
  };
}
