export type Sex = 'male' | 'female' | 'other';
export type Goal = 'lose' | 'maintain' | 'gain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type DietType =
  'omnivore' | 'vegetarian' | 'eggetarian' | 'vegan' | 'pescatarian' | 'keto' | 'other';
export type UnitSystem = 'metric' | 'imperial';

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const KCAL_PER_KG_BODY_WEIGHT = 7700;
export const DAYS_PER_WEEK = 7;
export const MAX_WEEKLY_PACE_WEIGHT_RATIO = 0.01;

export const CALORIE_FLOORS: Record<Sex, number> = {
  female: 1200,
  male: 1500,
  other: 1500,
};

export const PROTEIN_G_PER_KG: Record<Goal, number> = {
  lose: 1.6,
  gain: 1.6,
  maintain: 1.2,
};

export const FAT_CALORIE_SHARE = 0.25;
export const KCAL_PER_G_PROTEIN = 4;
export const KCAL_PER_G_CARBS = 4;
export const KCAL_PER_G_FAT = 9;

export const WATER_ML_PER_KG = 35;
export const WATER_ROUND_STEP_ML = 250;

export const ADULT_MIN_AGE = 18;

export const LB_PER_KG = 2.20462262185;
export const CM_PER_INCH = 2.54;
export const INCHES_PER_FOOT = 12;
export const ML_PER_FL_OZ = 29.5735295625;
