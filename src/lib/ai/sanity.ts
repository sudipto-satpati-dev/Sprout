import {
  AI_LOW_CONFIDENCE_THRESHOLD,
  AI_UNRECOGNIZED_CONFIDENCE_THRESHOLD,
  SANITY_ATWATER_HARD_TOLERANCE,
  SANITY_ATWATER_TOLERANCE,
  SANITY_MAX_KCAL_100,
  SANITY_MAX_MACRO_SUM_100,
  SANITY_MAX_SERVING_G,
  SANITY_MIN_SERVING_G,
} from './constants';
import type { AiFoodEstimateItem } from './schemas';

export interface CategoryCalorieRange {
  id: string;
  label: string;
  pattern: RegExp;
  excludePattern?: RegExp;
  minKcal100: number;
  maxKcal100: number;
}

/**
 * Category calorie ranges per 100 g / 100 ml for prepared foods (05_AI_AND_FOOD_ENGINE.md §3).
 */
export const FOOD_CATEGORY_RANGES: CategoryCalorieRange[] = [
  {
    id: 'oils_ghee',
    label: 'Oils and pure fats',
    pattern:
      /\b(?:olive oil|vegetable oil|coconut oil|mustard oil|sesame oil|ghee|clarified butter)\b/i,
    minKcal100: 700,
    maxKcal100: 900,
  },
  {
    id: 'leafy_vegetables',
    label: 'Leafy vegetables',
    pattern:
      /\b(?:spinach|lettuce|kale|arugula|cabbage|palak|methi|fenugreek leaves|greens)\b/i,
    excludePattern: /\b(?:paneer|aloo|pakora|paratha|cream|creamed|fried|curry|dal)\b/i,
    minKcal100: 8,
    maxKcal100: 60,
  },
  {
    id: 'cooked_rice',
    label: 'Cooked rice',
    pattern:
      /\b(?:cooked rice|steamed rice|white rice|brown rice|basmati rice|jeera rice)\b/i,
    excludePattern: /\b(?:fried|biryani|pulao|pudding|kheer|flour|raw|uncooked|dry)\b/i,
    minKcal100: 100,
    maxKcal100: 180,
  },
  {
    id: 'flatbreads',
    label: 'Flatbreads & rotis',
    pattern:
      /\b(?:roti|chapati|phulka|paratha|parantha|naan|bhakri|thepla|kulcha|tortilla)\b/i,
    minKcal100: 160,
    maxKcal100: 420,
  },
  {
    id: 'cooked_dal',
    label: 'Cooked dals & legumes',
    pattern: /\b(?:dal|daal|sambar|rasam|rajma|chole|chana masala|lentil soup)\b/i,
    excludePattern: /\b(?:dry|raw|flour|sev|namkeen|makhani)\b/i,
    minKcal100: 55,
    maxKcal100: 210,
  },
  {
    id: 'fresh_fruits',
    label: 'Fresh fruits',
    pattern:
      /\b(?:apple|banana|mango|papaya|orange|watermelon|strawberry|blueberry|grapes|guava|pear)\b/i,
    excludePattern: /\b(?:juice|jam|dried|chips|shake|smoothie|cake|pie|halwa)\b/i,
    minKcal100: 20,
    maxKcal100: 130,
  },
  {
    id: 'milk_curd',
    label: 'Milk & yogurt',
    pattern: /\b(?:milk|curd|dahi|yogurt|buttermilk|chaas|lassi)\b/i,
    excludePattern:
      /\b(?:condensed|powder|chocolate|ice cream|shake|paneer|barfi|peda)\b/i,
    minKcal100: 20,
    maxKcal100: 150,
  },
  {
    id: 'nuts_seeds',
    label: 'Nuts & seeds',
    pattern:
      /\b(?:almonds?|walnuts?|cashews?|peanuts?|pistachios?|chia seeds?|flax seeds?)\b/i,
    excludePattern: /\b(?:milk|butter|chikki|ladoo)\b/i,
    minKcal100: 450,
    maxKcal100: 720,
  },
];

export interface SanityCheckResult {
  /** Whether the estimate can be persisted to `foods` (hard bounds valid). */
  accepted: boolean;
  /** Whether the estimate should be retried once with Gemini before accepting/rejecting. */
  shouldRetry: boolean;
  /** Whether the item should carry the low-confidence warning in UI. */
  lowConfidence: boolean;
  /** Adjusted confidence in 0..1 (capped below 0.6 when soft checks fail). */
  adjustedConfidence: number;
  /** Hard failures that violate physical bounds. */
  hardFailures: string[];
  /** Soft warnings (Atwater variance, category range deviation, low model confidence). */
  warnings: string[];
}

export function matchCategoryRange(name: string): CategoryCalorieRange | null {
  for (const entry of FOOD_CATEGORY_RANGES) {
    if (entry.pattern.test(name)) {
      if (entry.excludePattern && entry.excludePattern.test(name)) {
        continue;
      }
      return entry;
    }
  }
  return null;
}

export function computeAtwaterKcal(item: {
  protein_100: number;
  carbs_100: number;
  fat_100: number;
}): number {
  return 4 * item.protein_100 + 4 * item.carbs_100 + 9 * item.fat_100;
}

/**
 * Validates AI-estimated per-100g nutrition against physical and category sanity bounds
 * from `docs/05_AI_AND_FOOD_ENGINE.md` §3.
 */
export function evaluateEstimateSanity(item: AiFoodEstimateItem): SanityCheckResult {
  const hardFailures: string[] = [];
  const warnings: string[] = [];

  if (
    !Number.isFinite(item.kcal_100) ||
    item.kcal_100 < 0 ||
    item.kcal_100 > SANITY_MAX_KCAL_100
  ) {
    hardFailures.push(
      `kcal_100 (${item.kcal_100}) must be between 0 and ${SANITY_MAX_KCAL_100}.`,
    );
  }

  if (
    item.protein_100 < 0 ||
    item.carbs_100 < 0 ||
    item.fat_100 < 0 ||
    item.fiber_100 < 0
  ) {
    hardFailures.push('Macronutrient values per 100 g cannot be negative.');
  }

  const macroSum = item.protein_100 + item.carbs_100 + item.fat_100;
  if (macroSum > SANITY_MAX_MACRO_SUM_100) {
    hardFailures.push(
      `protein + carbs + fat (${macroSum.toFixed(1)} g) exceeds ${SANITY_MAX_MACRO_SUM_100} g per 100 g.`,
    );
  }

  if (
    !Number.isFinite(item.serving_grams) ||
    item.serving_grams < SANITY_MIN_SERVING_G ||
    item.serving_grams > SANITY_MAX_SERVING_G
  ) {
    hardFailures.push(
      `serving_grams (${item.serving_grams}) must be between ${SANITY_MIN_SERVING_G} and ${SANITY_MAX_SERVING_G}.`,
    );
  }

  // Atwater check: 4*P + 4*C + 9*F within ±25% of kcal_100 (fiber excepted)
  const rawAtwater = computeAtwaterKcal(item);
  const netCarbs = Math.max(0, item.carbs_100 - item.fiber_100);
  const fiberAdjustedAtwater =
    4 * item.protein_100 + 4 * netCarbs + 2 * item.fiber_100 + 9 * item.fat_100;

  if (item.kcal_100 === 0) {
    if (rawAtwater > 10) {
      warnings.push('Calories are 0 despite non-zero macronutrients.');
    }
  } else if (item.kcal_100 >= 25 || rawAtwater >= 25) {
    const rawRelDiff = Math.abs(rawAtwater - item.kcal_100) / item.kcal_100;
    const fiberRelDiff = Math.abs(fiberAdjustedAtwater - item.kcal_100) / item.kcal_100;
    const bestRelDiff = Math.min(rawRelDiff, fiberRelDiff);

    if (bestRelDiff > SANITY_ATWATER_HARD_TOLERANCE) {
      hardFailures.push(
        `Atwater energy (${Math.round(rawAtwater)} kcal) differs by ${Math.round(bestRelDiff * 100)}% from kcal_100 (${Math.round(item.kcal_100)}).`,
      );
    } else if (bestRelDiff > SANITY_ATWATER_TOLERANCE) {
      warnings.push(
        `Macro energy (~${Math.round(rawAtwater)} kcal) varies from ${Math.round(item.kcal_100)} kcal.`,
      );
    }
  }

  // Category range check
  const category =
    matchCategoryRange(item.canonical_name) ?? matchCategoryRange(item.phrase);
  if (category) {
    const tooLow = item.kcal_100 < category.minKcal100 * 0.65;
    const tooHigh = item.kcal_100 > category.maxKcal100 * 1.35;
    const leafyOver =
      category.id === 'leafy_vegetables' && item.kcal_100 > category.maxKcal100;

    if (tooLow || tooHigh || leafyOver) {
      warnings.push(
        `Outside typical ${category.label.toLowerCase()} range (${category.minKcal100}-${category.maxKcal100} kcal/100g).`,
      );
    }
  }

  if (item.confidence < AI_UNRECOGNIZED_CONFIDENCE_THRESHOLD) {
    warnings.push('Model reported low recognition confidence.');
  } else if (item.confidence < AI_LOW_CONFIDENCE_THRESHOLD) {
    warnings.push('Approximate AI estimate.');
  }

  const accepted = hardFailures.length === 0;
  const shouldRetry = !accepted || warnings.length > 0;

  // Cap confidence below low-confidence threshold if any soft warning triggered
  let adjustedConfidence = Math.max(0, Math.min(1, item.confidence));
  if (!accepted) {
    adjustedConfidence = Math.min(adjustedConfidence, 0.25);
  } else if (warnings.length > 0 && adjustedConfidence >= AI_LOW_CONFIDENCE_THRESHOLD) {
    adjustedConfidence = 0.45;
  }

  const lowConfidence =
    !accepted || warnings.length > 0 || adjustedConfidence < AI_LOW_CONFIDENCE_THRESHOLD;

  return {
    accepted,
    shouldRetry,
    lowConfidence,
    adjustedConfidence: Math.round(adjustedConfidence * 100) / 100,
    hardFailures,
    warnings,
  };
}
