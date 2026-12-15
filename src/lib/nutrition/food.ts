export const MAX_FOOD_KCAL_PER_100G = 950;

export const GENERIC_UNIT_GRAMS: Record<string, number> = {
  g: 1,
  ml: 1,
  tsp: 5,
  tbsp: 15,
  cup: 240,
  glass: 250,
  bowl: 250,
};

export interface ServingNutritionInput {
  servingGrams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface Per100gNutrition {
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number;
}

export interface ScaledMacros {
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computePer100gFromServing(
  input: ServingNutritionInput,
): Per100gNutrition {
  if (!Number.isFinite(input.servingGrams) || input.servingGrams <= 0) {
    throw new Error('Serving grams must be greater than 0.');
  }

  const factor = 100 / input.servingGrams;
  return {
    kcal_100: round1(Math.max(0, input.kcal * factor)),
    protein_100: round1(Math.max(0, input.proteinG * factor)),
    carbs_100: round1(Math.max(0, input.carbsG * factor)),
    fat_100: round1(Math.max(0, input.fatG * factor)),
    fiber_100: round1(Math.max(0, input.fiberG * factor)),
  };
}

export function computeMacrosForGrams(
  per100: {
    kcal_100: number;
    protein_100: number;
    carbs_100: number;
    fat_100: number;
    fiber_100: number;
  },
  grams: number,
): ScaledMacros {
  const safeGrams = Math.max(0, grams);
  const factor = safeGrams / 100;

  return {
    grams: round1(safeGrams),
    kcal: round1(per100.kcal_100 * factor),
    protein_g: round1(per100.protein_100 * factor),
    carbs_g: round1(per100.carbs_100 * factor),
    fat_g: round1(per100.fat_100 * factor),
    fiber_g: round1(per100.fiber_100 * factor),
  };
}

export function parseAliasInput(raw: string): string[] {
  const seen = new Set<string>();
  const aliases: string[] = [];
  for (const part of raw.split(/[,|\n]+/)) {
    const trimmed = part.trim();
    if (trimmed.length < 2 || trimmed.length > 60) continue;
    const norm = trimmed.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    aliases.push(trimmed);
  }
  return aliases.slice(0, 10);
}
