import { GENERIC_UNIT_GRAMS, round1 } from '@/lib/nutrition';
import type { AvailableUnitOption, UnitLookupResult } from './types';

const METRIC_UNIT_GRAMS: Record<string, number> = {
  ...GENERIC_UNIT_GRAMS,
  kg: 1000,
  l: 1000,
};

/**
 * Resolves unit weight in grams using order:
 * 1. Explicit metric weights/volumes (g, kg, ml, l)
 * 2. Food-specific `food_units`
 * 3. `generic_units` table / constants (tsp, tbsp, cup, glass, bowl)
 * 4. `default_serving_g` fallback (with `assumed: true` when unit is piece/slice/plate)
 */
export function resolveGramsForUnit(params: {
  quantity: number;
  unit: string;
  foodUnits: { unit: string; grams: number }[];
  defaultServingG: number;
  isLiquid?: boolean;
  genericUnitOverrides?: Record<string, number>;
  explicitUnit?: boolean;
  phraseLabel?: string;
}): UnitLookupResult {
  const safeQty = Math.max(0.05, params.quantity);
  const unitKey = params.unit.trim().toLowerCase() || 'serving';
  const defaultServing = Math.max(1, Number(params.defaultServingG) || 100);
  const genericMap: Record<string, number> = {
    ...METRIC_UNIT_GRAMS,
    ...(params.genericUnitOverrides ?? {}),
  };

  const unitMap = new Map<string, number>();
  for (const u of params.foodUnits) {
    const key = u.unit.trim().toLowerCase();
    if (key && Number(u.grams) > 0) {
      unitMap.set(key, Number(u.grams));
    }
  }

  let gramsPerUnit: number;
  let assumed = false;
  let assumptionNote: string | null = null;
  const labelName = params.phraseLabel?.trim() || unitKey;

  const foodUnitGrams = unitMap.get(unitKey);
  const genericUnitGrams = genericMap[unitKey];

  if (unitKey === 'g' || unitKey === 'ml') {
    gramsPerUnit = 1;
  } else if (unitKey === 'kg' || unitKey === 'l') {
    gramsPerUnit = 1000;
  } else if (foodUnitGrams !== undefined) {
    gramsPerUnit = foodUnitGrams;
    if (
      !params.explicitUnit ||
      unitKey === 'piece' ||
      unitKey === 'bowl' ||
      unitKey === 'cup'
    ) {
      assumptionNote = `1 ${unitKey === 'piece' && params.phraseLabel ? labelName : unitKey} = ${Math.round(gramsPerUnit)} g`;
    }
  } else if (genericUnitGrams !== undefined) {
    gramsPerUnit = genericUnitGrams;
    assumed = true;
    assumptionNote = `Assumed 1 ${unitKey} = ${Math.round(gramsPerUnit)} g`;
  } else if (unitKey === 'serving') {
    gramsPerUnit = defaultServing;
    if (defaultServing !== 100) {
      assumptionNote = `1 serving = ${Math.round(gramsPerUnit)} g`;
    }
  } else {
    // Unknown food-specific unit (e.g. 'piece', 'slice', 'plate' missing from food_units)
    gramsPerUnit = defaultServing;
    assumed = true;
    assumptionNote = `Assumed 1 ${unitKey === 'piece' && params.phraseLabel ? labelName : unitKey} = ${Math.round(gramsPerUnit)} g`;
  }

  const availableUnits: AvailableUnitOption[] = [];
  const seen = new Set<string>();

  for (const [key, g] of unitMap.entries()) {
    seen.add(key);
    availableUnits.push({ unit: key, grams: round1(g) });
  }

  if (!seen.has('serving')) {
    seen.add('serving');
    availableUnits.push({ unit: 'serving', grams: round1(defaultServing) });
  }

  const baseUnit = params.isLiquid ? 'ml' : 'g';
  if (!seen.has(baseUnit)) {
    seen.add(baseUnit);
    availableUnits.push({ unit: baseUnit, grams: 1 });
  }

  for (const gu of ['bowl', 'cup', 'tbsp', 'tsp', 'glass']) {
    const guGrams = genericMap[gu];
    if (!seen.has(gu) && guGrams !== undefined) {
      seen.add(gu);
      availableUnits.push({ unit: gu, grams: guGrams, assumed: true });
    }
  }

  if (!seen.has(unitKey)) {
    availableUnits.unshift({
      unit: unitKey,
      grams: round1(gramsPerUnit),
      assumed,
    });
  }

  return {
    gramsPerUnit: round1(gramsPerUnit),
    totalGrams: round1(safeQty * gramsPerUnit),
    unit: unitKey,
    assumed,
    assumptionNote,
    availableUnits,
  };
}
