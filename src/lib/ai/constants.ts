export const AI_TIMEOUT_MS = 12_000;
export const AI_MAX_RETRIES = 2;
export const AI_RETRY_BASE_DELAY_MS = 350;

export const AI_TEMPERATURE_STRUCTURED = 0.2;
export const AI_TEMPERATURE_CREATIVE = 0.8;

export const AI_CACHE_TTL_DAYS = 30;
export const AI_CACHE_TTL_MS = AI_CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;

export const AI_LOW_CONFIDENCE_THRESHOLD = 0.6;
export const AI_UNRECOGNIZED_CONFIDENCE_THRESHOLD = 0.3;

export const FOOD_PARSE_PROMPT_VERSION = 'food_parse_v1';
export const FOOD_ESTIMATE_PROMPT_VERSION = 'food_estimate_v1';
export const RECIPE_SUGGEST_PROMPT_VERSION = 'recipe_suggest_v1';
export const WEEKLY_INSIGHTS_PROMPT_VERSION = 'weekly_insights_v1';

export const RECIPE_SUGGEST_DEFAULT_COUNT = 4;
export const RECIPE_SUGGEST_MAX_RESULTS = 5;
export const RECIPE_LIBRARY_MATCH_THRESHOLD = 0.7;
export const RECIPE_LIBRARY_MIN_MATCH_COUNT = 3;

export const ALLOWED_PARSE_UNITS = [
  'g',
  'kg',
  'ml',
  'l',
  'piece',
  'slice',
  'cup',
  'bowl',
  'plate',
  'glass',
  'tbsp',
  'tsp',
  'serving',
  'none',
] as const;

export const SANITY_MAX_KCAL_100 = 900;
export const SANITY_DB_MAX_KCAL_100 = 950;
export const SANITY_MAX_MACRO_SUM_100 = 105;
export const SANITY_ATWATER_TOLERANCE = 0.25;
export const SANITY_ATWATER_HARD_TOLERANCE = 0.55;
export const SANITY_MIN_SERVING_G = 1;
export const SANITY_MAX_SERVING_G = 1500;
