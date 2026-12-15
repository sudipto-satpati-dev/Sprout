import {
  ACTIVITY_FACTORS,
  CALORIE_FLOORS,
  DAYS_PER_WEEK,
  FAT_CALORIE_SHARE,
  KCAL_PER_G_CARBS,
  KCAL_PER_G_FAT,
  KCAL_PER_G_PROTEIN,
  KCAL_PER_KG_BODY_WEIGHT,
  MAX_WEEKLY_PACE_WEIGHT_RATIO,
  PROTEIN_G_PER_KG,
  WATER_ML_PER_KG,
  WATER_ROUND_STEP_ML,
  type ActivityLevel,
  type Goal,
  type Sex,
} from './constants';

export interface BmrInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
}

export interface TargetComputationInput extends BmrInput {
  activityLevel: ActivityLevel;
  goal: Goal;
  weeklyPaceKg?: number;
  calorieOverride?: number;
}

export interface MacroTargets {
  proteinTargetG: number;
  carbTargetG: number;
  fatTargetG: number;
}

export interface NutritionTargetsResult extends MacroTargets {
  bmr: number;
  tdee: number;
  calorieTarget: number;
  waterTargetMl: number;
  bmi: number;
  floorCalories: number;
  maxSafePaceKg: number;
  effectivePaceKg: number;
  wasPaceCapped: boolean;
  wasRaisedToFloor: boolean;
  isBelowFloor: boolean;
}

function assertPositiveFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive finite number`);
  }
}

/**
 * Mifflin-St Jeor BMR equation.
 * Male: 10w + 6.25h - 5a + 5
 * Female: 10w + 6.25h - 5a - 161
 * Other: average of male and female (offset -78)
 */
export function calculateBmr({ sex, weightKg, heightCm, ageYears }: BmrInput): number {
  assertPositiveFinite(weightKg, 'weightKg');
  assertPositiveFinite(heightCm, 'heightCm');
  if (!Number.isFinite(ageYears) || ageYears < 0) {
    throw new RangeError('ageYears must be a non-negative finite number');
  }

  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  const maleBmr = base + 5;
  const femaleBmr = base - 161;

  if (sex === 'male') return maleBmr;
  if (sex === 'female') return femaleBmr;
  return (maleBmr + femaleBmr) / 2;
}

export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  assertPositiveFinite(bmr, 'bmr');
  return bmr * ACTIVITY_FACTORS[activityLevel];
}

export function getCalorieFloor(sex: Sex): number {
  return CALORIE_FLOORS[sex];
}

export function checkCalorieFloor(
  calories: number,
  sex: Sex,
): { floorCalories: number; isBelowFloor: boolean } {
  const floorCalories = getCalorieFloor(sex);
  return {
    floorCalories,
    isBelowFloor: calories < floorCalories,
  };
}

export function getMaxSafeWeeklyPaceKg(weightKg: number): number {
  assertPositiveFinite(weightKg, 'weightKg');
  return Math.round(weightKg * MAX_WEEKLY_PACE_WEIGHT_RATIO * 100) / 100;
}

export function calculateMacrosFromCalories(params: {
  calorieTarget: number;
  weightKg: number;
  goal: Goal;
}): MacroTargets {
  const { calorieTarget, weightKg, goal } = params;
  assertPositiveFinite(calorieTarget, 'calorieTarget');
  assertPositiveFinite(weightKg, 'weightKg');

  const proteinTargetG = Math.round(weightKg * PROTEIN_G_PER_KG[goal]);
  const fatTargetG = Math.round((calorieTarget * FAT_CALORIE_SHARE) / KCAL_PER_G_FAT);

  const proteinKcal = proteinTargetG * KCAL_PER_G_PROTEIN;
  const fatKcal = fatTargetG * KCAL_PER_G_FAT;
  const remainingKcal = Math.max(0, calorieTarget - proteinKcal - fatKcal);
  const carbTargetG = Math.round(remainingKcal / KCAL_PER_G_CARBS);

  return {
    proteinTargetG,
    carbTargetG,
    fatTargetG,
  };
}

export function calculateWaterTargetMl(weightKg: number): number {
  assertPositiveFinite(weightKg, 'weightKg');
  const rawMl = weightKg * WATER_ML_PER_KG;
  return Math.max(
    WATER_ROUND_STEP_ML,
    Math.round(rawMl / WATER_ROUND_STEP_ML) * WATER_ROUND_STEP_ML,
  );
}

export function calculateBmi(weightKg: number, heightCm: number): number {
  assertPositiveFinite(weightKg, 'weightKg');
  assertPositiveFinite(heightCm, 'heightCm');
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

export function computeNutritionTargets(
  input: TargetComputationInput,
): NutritionTargetsResult {
  const rawBmr = calculateBmr(input);
  const rawTdee = calculateTdee(rawBmr, input.activityLevel);
  const floorCalories = getCalorieFloor(input.sex);
  const maxSafePaceKg = getMaxSafeWeeklyPaceKg(input.weightKg);

  const requestedPace =
    input.goal === 'maintain' ? 0 : Math.max(0, input.weeklyPaceKg ?? 0.5);
  const effectivePaceKg =
    input.goal === 'maintain' ? 0 : Math.min(requestedPace, maxSafePaceKg);
  const wasPaceCapped = input.goal !== 'maintain' && requestedPace > maxSafePaceKg;

  const dailyDelta = (effectivePaceKg * KCAL_PER_KG_BODY_WEIGHT) / DAYS_PER_WEEK;
  let computedCalories = rawTdee;
  if (input.goal === 'lose') {
    computedCalories = rawTdee - dailyDelta;
  } else if (input.goal === 'gain') {
    computedCalories = rawTdee + dailyDelta;
  }

  const roundedComputed = Math.round(computedCalories);
  const wasRaisedToFloor = roundedComputed < floorCalories;
  const autoCalorieTarget = wasRaisedToFloor ? floorCalories : roundedComputed;

  const calorieTarget =
    input.calorieOverride !== undefined
      ? Math.round(input.calorieOverride)
      : autoCalorieTarget;

  const { isBelowFloor } = checkCalorieFloor(calorieTarget, input.sex);
  const macros = calculateMacrosFromCalories({
    calorieTarget,
    weightKg: input.weightKg,
    goal: input.goal,
  });

  return {
    bmr: Math.round(rawBmr),
    tdee: Math.round(rawTdee),
    calorieTarget,
    ...macros,
    waterTargetMl: calculateWaterTargetMl(input.weightKg),
    bmi: calculateBmi(input.weightKg, input.heightCm),
    floorCalories,
    maxSafePaceKg,
    effectivePaceKg,
    wasPaceCapped,
    wasRaisedToFloor: input.calorieOverride === undefined ? wasRaisedToFloor : false,
    isBelowFloor,
  };
}
