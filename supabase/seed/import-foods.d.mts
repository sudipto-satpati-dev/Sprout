export interface GenericUnitSeed {
  unit: string;
  grams: number;
  note: string;
}

export interface ParsedSeedFoodRow {
  food: {
    name: string;
    brand: string | null;
    cuisine: string | null;
    kcal_100: number;
    protein_100: number;
    carbs_100: number;
    fat_100: number;
    fiber_100: number;
    sugar_100: number | null;
    sodium_mg_100: number | null;
    is_liquid: boolean;
    default_serving_g: number;
    default_serving_label: string;
    source: string;
    source_ref: string;
    verified: boolean;
  };
  aliases: string[];
  units: { unit: string; grams: number }[];
}

export const GENERIC_UNITS: GenericUnitSeed[];
export function parseCsvLine(line: string): string[];
export function parseFoodsCsv(csvText: string): ParsedSeedFoodRow[];
