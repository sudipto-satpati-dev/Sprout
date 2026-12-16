import { shiftIsoDate } from './date';
import { round1 } from './food';
import type { DietEnum } from '@/types';

export const EXPIRING_SOON_DAYS = 3;
export const KETO_MAX_CARBS_PER_SERVING = 30;

export const RECIPE_SCORE_WEIGHTS = {
  pantry: 0.5,
  calories: 0.2,
  protein: 0.15,
  time: 0.1,
  expiry: 0.05,
} as const;

export const COOKING_CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Proteins',
  'Grains',
  'Spices & Oils',
  'Other',
] as const;

export type CookingCategory = (typeof COOKING_CATEGORIES)[number];

export interface RecipeIngredientEntry {
  name: string;
  food_id?: string | null;
  quantity: number;
  unit: string;
  grams: number;
  optional?: boolean;
  aliases?: string[];
}

export interface RecipeStepEntry {
  n: number;
  text: string;
  timer_seconds?: number | null;
}

export interface PantryCandidate {
  id: string;
  food_id: string | null;
  name: string;
  quantity: number | null;
  unit: string;
  grams: number | null;
  category?: string | null;
  expires_on: string | null;
  is_staple: boolean;
}

export type PantryExpiryStatus = 'expired' | 'expiring_soon' | 'fresh' | 'none';

export interface PantryIngredientMatch {
  ingredient: RecipeIngredientEntry;
  inPantry: boolean;
  pantryItemId: string | null;
  matchedViaStaple: boolean;
  expiringSoon: boolean;
}

export interface PantryMatchSummary {
  have: PantryIngredientMatch[];
  missing: PantryIngredientMatch[];
  haveCount: number;
  totalCount: number;
  pantryMatchRatio: number;
  usesExpiringItem: boolean;
}

export interface RecipeSafetyInput {
  title: string;
  description?: string | null;
  diet?: DietEnum | string | null;
  carbs_per_serving?: number | null;
  ingredients: RecipeIngredientEntry[];
}

export interface RecipeSafetyResult {
  safe: boolean;
  violations: string[];
}

export interface RecipeScoreInput {
  pantryMatchRatio: number;
  kcalPerServing: number | null;
  proteinPerServing: number | null;
  totalMinutes: number | null;
  usesExpiringItem: boolean;
  remainingKcal: number | null;
  remainingProteinG: number | null;
  maxMinutes: number | null;
}

export interface RecipeScoreBreakdown {
  score: number;
  pantryMatch: number;
  calorieFit: number;
  proteinFit: number;
  timeFit: number;
  expiryBonus: number;
}

export interface PantryDeductionPreviewItem {
  pantryItemId: string;
  pantryName: string;
  currentGrams: number;
  deductGrams: number;
  nextGrams: number;
  currentQuantity: number | null;
  nextQuantity: number | null;
  unit: string;
}

export interface HomeCookingMealInput {
  log_date: string;
  is_home_cooked: boolean;
}

export interface HomeCookingStats {
  homeCookedMeals: number;
  eatingOutMeals: number;
  totalMeals: number;
  homeCookedRatioPct: number;
  cookingStreakDays: number;
  estimatedMoneySaved: number | null;
  homeCookedThisMonth: number;
}

const PREP_ADJECTIVES = new Set([
  'fresh',
  'chopped',
  'diced',
  'sliced',
  'minced',
  'grated',
  'crumbled',
  'cooked',
  'boiled',
  'steamed',
  'roasted',
  'baked',
  'grilled',
  'raw',
  'plain',
  'baby',
  'frozen',
  'canned',
  'drained',
  'rinsed',
  'large',
  'medium',
  'small',
  'fine',
  'finely',
  'coarsely',
  'whole',
  'warm',
  'cold',
  'chilled',
  'lean',
  'boneless',
  'skinless',
]);

const UNIVERSAL_STAPLE_NAMES = new Set(['water', 'salt', 'sea salt', 'black pepper']);

const MEAT_KEYWORDS = [
  'chicken',
  'beef',
  'pork',
  'lamb',
  'mutton',
  'goat',
  'turkey',
  'duck',
  'bacon',
  'ham',
  'sausage',
  'pepperoni',
  'salami',
  'prosciutto',
  'steak',
  'veal',
  'venison',
  'meat',
  'keema',
  'ground turkey',
  'ground beef',
];

const FISH_SEAFOOD_KEYWORDS = [
  'fish',
  'salmon',
  'tuna',
  'cod',
  'tilapia',
  'mackerel',
  'sardine',
  'trout',
  'rohu',
  'hilsa',
  'pomfret',
  'shrimp',
  'prawn',
  'crab',
  'lobster',
  'scallop',
  'clam',
  'mussel',
  'oyster',
  'squid',
  'calamari',
  'anchovy',
  'seafood',
  'shellfish',
];

const EGG_KEYWORDS = ['egg', 'eggs', 'egg white', 'egg yolk', 'mayonnaise', 'mayo'];

const DAIRY_KEYWORDS = [
  'milk',
  'paneer',
  'cheese',
  'cheddar',
  'mozzarella',
  'parmesan',
  'feta',
  'ricotta',
  'cottage cheese',
  'butter',
  'ghee',
  'yogurt',
  'yoghurt',
  'curd',
  'dahi',
  'cream',
  'heavy cream',
  'sour cream',
  'whey',
  'casein',
  'buttermilk',
  'khoya',
  'mawa',
  'malai',
  'lassi',
  'kefir',
  'ice cream',
];

const PEANUT_KEYWORDS = ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'peanut butter'];

const TREE_NUT_KEYWORDS = [
  'almond',
  'almonds',
  'cashew',
  'cashews',
  'walnut',
  'walnuts',
  'pecan',
  'pecans',
  'pistachio',
  'pistachios',
  'hazelnut',
  'hazelnuts',
  'macadamia',
  'brazil nut',
  'pine nut',
  'chestnut',
  'mixed nuts',
  'tree nut',
  'almond butter',
  'cashew butter',
  'nutella',
];

const GLUTEN_WHEAT_KEYWORDS = [
  'wheat',
  'whole wheat',
  'atta',
  'maida',
  'all purpose flour',
  'flour',
  'bread',
  'toast',
  'roti',
  'chapati',
  'phulka',
  'paratha',
  'naan',
  'pasta',
  'spaghetti',
  'noodle',
  'noodles',
  'semolina',
  'rava',
  'suji',
  'barley',
  'rye',
  'couscous',
  'seitan',
  'pita',
  'tortilla',
];

const SOY_KEYWORDS = [
  'soy',
  'soya',
  'soybean',
  'tofu',
  'edamame',
  'tempeh',
  'miso',
  'soy sauce',
  'tamari',
];

const SESAME_KEYWORDS = ['sesame', 'tahini', 'til'];

const SHELLFISH_KEYWORDS = [
  'shrimp',
  'prawn',
  'crab',
  'lobster',
  'scallop',
  'clam',
  'mussel',
  'oyster',
  'squid',
  'calamari',
  'shellfish',
  'crustacean',
];

const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  peanut: PEANUT_KEYWORDS,
  peanuts: PEANUT_KEYWORDS,
  groundnut: PEANUT_KEYWORDS,
  'tree nut': TREE_NUT_KEYWORDS,
  'tree nuts': TREE_NUT_KEYWORDS,
  nut: [...PEANUT_KEYWORDS, ...TREE_NUT_KEYWORDS],
  nuts: [...PEANUT_KEYWORDS, ...TREE_NUT_KEYWORDS],
  almond: ['almond', 'almonds', 'almond milk', 'almond butter'],
  cashew: ['cashew', 'cashews', 'cashew butter'],
  walnut: ['walnut', 'walnuts'],
  dairy: DAIRY_KEYWORDS,
  milk: DAIRY_KEYWORDS,
  lactose: DAIRY_KEYWORDS,
  egg: EGG_KEYWORDS,
  eggs: EGG_KEYWORDS,
  soy: SOY_KEYWORDS,
  soya: SOY_KEYWORDS,
  soybean: SOY_KEYWORDS,
  gluten: GLUTEN_WHEAT_KEYWORDS,
  wheat: GLUTEN_WHEAT_KEYWORDS,
  fish: FISH_SEAFOOD_KEYWORDS,
  seafood: FISH_SEAFOOD_KEYWORDS,
  shellfish: SHELLFISH_KEYWORDS,
  sesame: SESAME_KEYWORDS,
  mustard: ['mustard', 'mustard seed', 'mustard oil'],
  chickpea: ['chickpea', 'chickpeas', 'chana', 'besan', 'garbanzo', 'hummus'],
  lentil: ['lentil', 'lentils', 'dal', 'toor dal', 'moong dal', 'masoor dal', 'urad dal'],
};

const PLANT_MILK_PREFIXES = [
  'almond',
  'oat',
  'soy',
  'soya',
  'coconut',
  'cashew',
  'rice',
  'hemp',
];
const NUT_BUTTER_PREFIXES = [
  'peanut',
  'almond',
  'cashew',
  'sunflower',
  'cocoa',
  'shea',
  'coconut',
];

export function normalizeCookingPhrase(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeIngredientCore(value: string): string {
  const words = normalizeCookingPhrase(value)
    .split(' ')
    .filter((w) => w && !PREP_ADJECTIVES.has(w))
    .map((w) => {
      if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
      if (w.length > 4 && w.endsWith('oes')) return w.slice(0, -2);
      if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
      return w;
    });
  return words.join(' ').trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textMatchesKeyword(normalizedText: string, keyword: string): boolean {
  const normKeyword = normalizeCookingPhrase(keyword);
  if (!normKeyword) return false;

  if (normKeyword === 'milk') {
    const milkPattern = /\bmilk\b/g;
    let match: RegExpExecArray | null;
    while ((match = milkPattern.exec(normalizedText)) !== null) {
      const before = normalizedText.slice(0, match.index).trim().split(' ').pop() ?? '';
      if (!PLANT_MILK_PREFIXES.includes(before)) {
        return true;
      }
    }
    return false;
  }

  if (normKeyword === 'butter') {
    const butterPattern = /\bbutter\b/g;
    let match: RegExpExecArray | null;
    while ((match = butterPattern.exec(normalizedText)) !== null) {
      const before = normalizedText.slice(0, match.index).trim().split(' ').pop() ?? '';
      if (!NUT_BUTTER_PREFIXES.includes(before)) {
        return true;
      }
    }
    return false;
  }

  const pattern = new RegExp(`\\b${escapeRegex(normKeyword)}s?\\b`, 'i');
  return pattern.test(normalizedText);
}

function textMatchesAnyKeyword(
  normalizedText: string,
  keywords: string[],
): string | null {
  for (const kw of keywords) {
    if (textMatchesKeyword(normalizedText, kw)) {
      return kw;
    }
  }
  return null;
}

/**
 * Deterministic server- and client-usable safety filter for recipes.
 * Rejects any recipe violating the user's `allergies` or `diet` based on
 * ingredient names, aliases, title, description, and recipe macro/diet hints.
 */
export function checkRecipeSafety(
  recipe: RecipeSafetyInput,
  constraints: {
    allergies?: readonly string[] | null;
    diet?: DietEnum | string | null;
  },
): RecipeSafetyResult {
  const violations: string[] = [];
  const allergies = (constraints.allergies ?? [])
    .map((a) => normalizeCookingPhrase(a))
    .filter(Boolean);
  const diet = constraints.diet ? String(constraints.diet).toLowerCase() : null;

  const searchableSegments = [
    normalizeCookingPhrase(recipe.title),
    normalizeCookingPhrase(recipe.description ?? ''),
    ...recipe.ingredients.flatMap((ing) => [
      normalizeCookingPhrase(ing.name),
      ...(ing.aliases ?? []).map(normalizeCookingPhrase),
    ]),
  ].filter(Boolean);

  // Check allergies strictly across all recipe text & ingredients
  for (const allergy of allergies) {
    const synonyms = ALLERGEN_SYNONYMS[allergy] ?? [
      allergy,
      normalizeIngredientCore(allergy),
    ];
    const hit = searchableSegments.some((seg) =>
      Boolean(textMatchesAnyKeyword(seg, synonyms)),
    );
    if (hit) {
      violations.push(`Contains allergen: ${allergy}`);
    }
  }

  // Check dietary restrictions
  const ingredientTexts = recipe.ingredients.flatMap((ing) => [
    normalizeCookingPhrase(ing.name),
    ...(ing.aliases ?? []).map(normalizeCookingPhrase),
  ]);
  const titleText = normalizeCookingPhrase(recipe.title);
  const allDietSegments = [titleText, ...ingredientTexts].filter(Boolean);

  if (diet === 'vegan') {
    const veganForbidden = [
      ...MEAT_KEYWORDS,
      ...FISH_SEAFOOD_KEYWORDS,
      ...EGG_KEYWORDS,
      ...DAIRY_KEYWORDS,
      'honey',
    ];
    if (
      allDietSegments.some((seg) => Boolean(textMatchesAnyKeyword(seg, veganForbidden)))
    ) {
      violations.push('Not suitable for vegan diet');
    }
  } else if (diet === 'vegetarian') {
    const vegForbidden = [...MEAT_KEYWORDS, ...FISH_SEAFOOD_KEYWORDS, ...EGG_KEYWORDS];
    if (
      allDietSegments.some((seg) => Boolean(textMatchesAnyKeyword(seg, vegForbidden)))
    ) {
      violations.push('Not suitable for vegetarian diet');
    }
  } else if (diet === 'eggetarian') {
    const eggDietForbidden = [...MEAT_KEYWORDS, ...FISH_SEAFOOD_KEYWORDS];
    if (
      allDietSegments.some((seg) => Boolean(textMatchesAnyKeyword(seg, eggDietForbidden)))
    ) {
      violations.push('Not suitable for eggetarian diet');
    }
  } else if (diet === 'pescatarian') {
    if (
      allDietSegments.some((seg) => Boolean(textMatchesAnyKeyword(seg, MEAT_KEYWORDS)))
    ) {
      violations.push('Not suitable for pescatarian diet');
    }
  } else if (diet === 'keto') {
    if (
      typeof recipe.carbs_per_serving === 'number' &&
      recipe.carbs_per_serving > KETO_MAX_CARBS_PER_SERVING
    ) {
      violations.push('Exceeds keto carbohydrate target');
    }
  }

  return {
    safe: violations.length === 0,
    violations: Array.from(new Set(violations)),
  };
}

export function filterSafeRecipes<T extends RecipeSafetyInput>(
  recipes: readonly T[],
  constraints: {
    allergies?: readonly string[] | null;
    diet?: DietEnum | string | null;
  },
): T[] {
  return recipes.filter((r) => checkRecipeSafety(r, constraints).safe);
}

/**
 * Computes day difference `toIso - fromIso` in whole days (YYYY-MM-DD).
 */
export function diffIsoDays(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00.000Z`);
  const toMs = Date.parse(`${toIso}T00:00:00.000Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function getPantryExpiryStatus(
  expiresOn: string | null | undefined,
  todayIso: string,
): PantryExpiryStatus {
  if (!expiresOn) return 'none';
  const daysLeft = diffIsoDays(todayIso, expiresOn);
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= EXPIRING_SOON_DAYS) return 'expiring_soon';
  return 'fresh';
}

export function doIngredientNamesMatch(a: string, b: string): boolean {
  const normA = normalizeIngredientCore(a);
  const normB = normalizeIngredientCore(b);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // Allow safe multi-word containment when one phrase clearly specifies the other (e.g. "paneer" vs "fresh paneer")
  const tokensA = new Set(normA.split(' '));
  const tokensB = new Set(normB.split(' '));
  if (tokensA.size === 1 && tokensB.has(normA)) return true;
  if (tokensB.size === 1 && tokensA.has(normB)) return true;

  // Handle common pantry aliases
  const pair = [normA, normB].sort().join('|');
  const EQUIVALENT_PAIRS = new Set([
    'cilantro|coriander',
    'coriander|fresh coriander',
    'curd|plain yogurt',
    'curd|yogurt',
    'dahi|yogurt',
    'garbanzo bean|chickpea',
    'chickpea|kabuli chana',
    'oat|rolled oat',
    'rice|white rice',
    'atta|whole wheat flour',
    'besan|chickpea flour',
    'bell pepper|capsicum',
    'green pea|pea',
    'rava|semolina',
    'suji|semolina',
  ]);
  return EQUIVALENT_PAIRS.has(pair);
}

/**
 * Evaluates recipe ingredients against the user's pantry.
 * Staples (`is_staple`) and universal basics (`water`, `salt`) count as present.
 * Missing optional ingredients do not penalize `pantryMatchRatio`.
 */
export function computePantryMatch(
  ingredients: readonly RecipeIngredientEntry[],
  pantryItems: readonly PantryCandidate[],
  todayIso: string,
): PantryMatchSummary {
  const activePantry = pantryItems.filter((item) => {
    const expired = getPantryExpiryStatus(item.expires_on, todayIso) === 'expired';
    if (expired) return false;
    if (item.is_staple) return true;
    return item.grams === null || Number(item.grams) > 0;
  });

  const have: PantryIngredientMatch[] = [];
  const missing: PantryIngredientMatch[] = [];
  let requiredGramsTotal = 0;
  let matchedRequiredGrams = 0;
  let usesExpiringItem = false;

  for (const ingredient of ingredients) {
    const core = normalizeIngredientCore(ingredient.name);
    const isUniversalStaple = UNIVERSAL_STAPLE_NAMES.has(core);

    const matchedPantry =
      activePantry.find(
        (p) =>
          (ingredient.food_id && p.food_id && ingredient.food_id === p.food_id) ||
          doIngredientNamesMatch(p.name, ingredient.name) ||
          (ingredient.aliases ?? []).some((alias) =>
            doIngredientNamesMatch(p.name, alias),
          ),
      ) ?? null;

    const inPantry = Boolean(matchedPantry) || isUniversalStaple;
    const expiryStatus = matchedPantry
      ? getPantryExpiryStatus(matchedPantry.expires_on, todayIso)
      : 'none';
    const expiringSoon = expiryStatus === 'expiring_soon';
    if (inPantry && expiringSoon) {
      usesExpiringItem = true;
    }

    const matchEntry: PantryIngredientMatch = {
      ingredient,
      inPantry,
      pantryItemId: matchedPantry?.id ?? null,
      matchedViaStaple: Boolean(matchedPantry?.is_staple) || isUniversalStaple,
      expiringSoon,
    };

    if (inPantry) {
      have.push(matchEntry);
    } else if (!ingredient.optional) {
      missing.push(matchEntry);
    } else {
      // Optional missing items still show in missing list only if helpful, or keep have/missing clear:
      missing.push(matchEntry);
    }

    if (!ingredient.optional) {
      const ingGrams = Math.max(1, Number(ingredient.grams) || 50);
      requiredGramsTotal += ingGrams;
      if (inPantry) {
        if (
          matchedPantry &&
          !matchedPantry.is_staple &&
          matchedPantry.grams !== null &&
          Number(matchedPantry.grams) > 0
        ) {
          matchedRequiredGrams += Math.min(ingGrams, Number(matchedPantry.grams));
        } else {
          matchedRequiredGrams += ingGrams;
        }
      }
    }
  }

  const pantryMatchRatio =
    requiredGramsTotal > 0 ? Math.min(1, matchedRequiredGrams / requiredGramsTotal) : 1;

  return {
    have,
    missing,
    haveCount: have.length,
    totalCount: ingredients.length,
    pantryMatchRatio: Math.round(pantryMatchRatio * 1000) / 1000,
    usesExpiringItem,
  };
}

/**
 * Deterministic scoring formula per `05_AI_AND_FOOD_ENGINE.md` §5:
 * score = 0.5*pantry_match + 0.2*calorie_fit + 0.15*protein_fit + 0.1*time_fit + 0.05*expiry_bonus
 */
export function scoreRecipeCandidate(input: RecipeScoreInput): RecipeScoreBreakdown {
  const pantryMatch = Math.max(0, Math.min(1, input.pantryMatchRatio));

  let calorieFit = 0.7;
  if (
    typeof input.kcalPerServing === 'number' &&
    input.kcalPerServing > 0 &&
    typeof input.remainingKcal === 'number'
  ) {
    const budget = Math.max(250, input.remainingKcal);
    if (input.kcalPerServing <= budget) {
      // Best fit when a single meal uses ~30%-85% of remaining budget
      const share = input.kcalPerServing / budget;
      calorieFit = share >= 0.25 ? 1 : 0.65 + share;
    } else {
      const overRatio = (input.kcalPerServing - budget) / budget;
      calorieFit = Math.max(0, 1 - overRatio * 1.25);
    }
  }

  let proteinFit = 0.6;
  if (typeof input.proteinPerServing === 'number' && input.proteinPerServing >= 0) {
    const proteinGoalTarget =
      typeof input.remainingProteinG === 'number' && input.remainingProteinG > 0
        ? Math.min(45, Math.max(18, input.remainingProteinG * 0.4))
        : 25;
    proteinFit = Math.min(1, input.proteinPerServing / proteinGoalTarget);
  }

  let timeFit = 0.85;
  if (typeof input.totalMinutes === 'number' && input.totalMinutes >= 0) {
    const maxMin = Math.max(10, input.maxMinutes ?? 40);
    if (input.totalMinutes <= maxMin) {
      timeFit = 1;
    } else {
      const over = (input.totalMinutes - maxMin) / maxMin;
      timeFit = Math.max(0, 1 - over);
    }
  }

  const expiryBonus = input.usesExpiringItem ? 1 : 0;

  const score =
    RECIPE_SCORE_WEIGHTS.pantry * pantryMatch +
    RECIPE_SCORE_WEIGHTS.calories * calorieFit +
    RECIPE_SCORE_WEIGHTS.protein * proteinFit +
    RECIPE_SCORE_WEIGHTS.time * timeFit +
    RECIPE_SCORE_WEIGHTS.expiry * expiryBonus;

  return {
    score: Math.round(score * 1000) / 1000,
    pantryMatch: Math.round(pantryMatch * 1000) / 1000,
    calorieFit: Math.round(calorieFit * 1000) / 1000,
    proteinFit: Math.round(proteinFit * 1000) / 1000,
    timeFit: Math.round(timeFit * 1000) / 1000,
    expiryBonus,
  };
}

/**
 * Computes pantry deductions when cooking `cookedServings` of a recipe with `recipeServings`.
 * Never subtracts staples or drops pantry grams/quantity below 0.
 */
export function computePantryDeductions(params: {
  ingredients: readonly RecipeIngredientEntry[];
  recipeServings: number;
  cookedServings: number;
  pantryItems: readonly PantryCandidate[];
}): PantryDeductionPreviewItem[] {
  const baseServings = Math.max(1, params.recipeServings);
  const scale = Math.max(0.25, params.cookedServings) / baseServings;
  const previews: PantryDeductionPreviewItem[] = [];
  const accumulatedByPantryId = new Map<string, number>();

  for (const ing of params.ingredients) {
    const matched = params.pantryItems.find(
      (p) =>
        !p.is_staple &&
        ((ing.food_id && p.food_id && ing.food_id === p.food_id) ||
          doIngredientNamesMatch(p.name, ing.name)),
    );
    if (!matched) continue;

    const currentGrams = Math.max(0, Number(matched.grams ?? 0));
    if (currentGrams <= 0) continue;

    const deductGrams = round1(Math.max(0, Number(ing.grams || 0) * scale));
    if (deductGrams <= 0) continue;

    accumulatedByPantryId.set(
      matched.id,
      (accumulatedByPantryId.get(matched.id) ?? 0) + deductGrams,
    );
  }

  for (const [pantryId, totalDeduct] of accumulatedByPantryId.entries()) {
    const item = params.pantryItems.find((p) => p.id === pantryId);
    if (!item) continue;

    const currentGrams = Math.max(0, round1(Number(item.grams ?? 0)));
    const appliedDeduct = round1(Math.min(currentGrams, totalDeduct));
    const nextGrams = Math.max(0, round1(currentGrams - appliedDeduct));

    let nextQuantity: number | null = item.quantity;
    if (item.quantity !== null && currentGrams > 0) {
      const ratio = nextGrams / currentGrams;
      nextQuantity = Math.max(0, round1(Number(item.quantity) * ratio));
    }

    previews.push({
      pantryItemId: item.id,
      pantryName: item.name,
      currentGrams,
      deductGrams: appliedDeduct,
      nextGrams,
      currentQuantity: item.quantity,
      nextQuantity,
      unit: item.unit,
    });
  }

  return previews;
}

/**
 * Computes home-cooking ratio, cooking streak (local dates), and optional money saved.
 */
export function computeHomeCookingStats(params: {
  meals: readonly HomeCookingMealInput[];
  cookedDates: readonly string[];
  todayIso: string;
  eatingOutAvgCost: number | null | undefined;
}): HomeCookingStats {
  const monthPrefix = params.todayIso.slice(0, 7);
  let homeCookedMeals = 0;
  let eatingOutMeals = 0;
  let homeCookedThisMonth = 0;

  const homeCookedDays = new Set<string>(params.cookedDates);

  for (const meal of params.meals) {
    if (meal.is_home_cooked) {
      homeCookedMeals += 1;
      homeCookedDays.add(meal.log_date);
      if (meal.log_date.startsWith(monthPrefix)) {
        homeCookedThisMonth += 1;
      }
    } else {
      eatingOutMeals += 1;
    }
  }

  const totalMeals = homeCookedMeals + eatingOutMeals;
  const homeCookedRatioPct =
    totalMeals > 0 ? Math.round((homeCookedMeals / totalMeals) * 100) : 0;

  // Streak counts consecutive days up to todayIso (allowing today to be pending if yesterday was home-cooked)
  let streak = 0;
  let cursor = homeCookedDays.has(params.todayIso)
    ? params.todayIso
    : shiftIsoDate(params.todayIso, -1);

  while (homeCookedDays.has(cursor)) {
    streak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }

  const avgCost =
    typeof params.eatingOutAvgCost === 'number' && params.eatingOutAvgCost > 0
      ? params.eatingOutAvgCost
      : null;

  const estimatedMoneySaved =
    avgCost !== null ? Math.round(homeCookedThisMonth * avgCost * 100) / 100 : null;

  return {
    homeCookedMeals,
    eatingOutMeals,
    totalMeals,
    homeCookedRatioPct,
    cookingStreakDays: streak,
    estimatedMoneySaved,
    homeCookedThisMonth,
  };
}

export function inferFoodCategory(name: string): CookingCategory {
  const norm = normalizeCookingPhrase(name);
  if (!norm) return 'Other';

  if (
    textMatchesAnyKeyword(norm, [
      'milk',
      'paneer',
      'cheese',
      'yogurt',
      'yoghurt',
      'curd',
      'dahi',
      'butter',
      'ghee',
      'cream',
      'buttermilk',
    ])
  ) {
    return 'Dairy';
  }

  if (
    textMatchesAnyKeyword(norm, [
      ...MEAT_KEYWORDS,
      ...FISH_SEAFOOD_KEYWORDS,
      'egg',
      'eggs',
      'tofu',
      'tempeh',
      'soya',
      'soy chunk',
      'whey',
      'dal',
      'lentil',
      'chickpea',
      'chana',
      'rajma',
      'kidney bean',
      'moong',
      'sprout',
      'peanut',
    ])
  ) {
    return 'Proteins';
  }

  if (
    textMatchesAnyKeyword(norm, [
      'onion',
      'tomato',
      'spinach',
      'palak',
      'broccoli',
      'carrot',
      'pea',
      'peas',
      'bell pepper',
      'capsicum',
      'cucumber',
      'garlic',
      'ginger',
      'chili',
      'chilli',
      'coriander',
      'cilantro',
      'potato',
      'sweet potato',
      'green bean',
      'lettuce',
      'cabbage',
      'cauliflower',
      'zucchini',
      'mushroom',
      'okra',
      'eggplant',
    ])
  ) {
    return 'Vegetables';
  }

  if (
    textMatchesAnyKeyword(norm, [
      'banana',
      'apple',
      'berry',
      'blueberries',
      'strawberry',
      'mango',
      'orange',
      'lemon',
      'lime',
      'avocado',
      'grapes',
      'papaya',
      'watermelon',
    ])
  ) {
    return 'Fruits';
  }

  if (
    textMatchesAnyKeyword(norm, [
      'rice',
      'oat',
      'oats',
      'bread',
      'toast',
      'roti',
      'chapati',
      'flour',
      'atta',
      'besan',
      'quinoa',
      'poha',
      'semolina',
      'rava',
      'suji',
      'pasta',
      'noodle',
      'chia',
      'flax',
    ])
  ) {
    return 'Grains';
  }

  if (
    textMatchesAnyKeyword(norm, [
      'oil',
      'olive oil',
      'salt',
      'pepper',
      'turmeric',
      'cumin',
      'jeera',
      'spice',
      'masala',
      'soy sauce',
      'vinegar',
      'mustard',
      'chili powder',
      'cinnamon',
      'cardamom',
    ])
  ) {
    return 'Spices & Oils';
  }

  return 'Other';
}
