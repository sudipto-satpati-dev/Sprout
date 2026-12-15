import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_FACTORS,
  CALORIE_FLOORS,
  calculateAge,
  calculateBmi,
  calculateBmr,
  calculateMacrosFromCalories,
  calculateTdee,
  calculateWaterTargetMl,
  checkCalorieFloor,
  cmToFtIn,
  computeNutritionTargets,
  flOzToMl,
  ftInToCm,
  getMaxSafeWeeklyPaceKg,
  isAdult,
  kgToLb,
  lbToKg,
  mlToFlOz,
} from '@/lib/nutrition';

describe('BMR and TDEE calculations', () => {
  it('computes Mifflin-St Jeor BMR accurately for male, female, and other', () => {
    // 10*70 + 6.25*175 - 5*30 + 5 = 700 + 1093.75 - 150 + 5 = 1648.75
    const maleBmr = calculateBmr({
      sex: 'male',
      weightKg: 70,
      heightCm: 175,
      ageYears: 30,
    });
    expect(maleBmr).toBeCloseTo(1648.75, 5);

    // 10*60 + 6.25*165 - 5*28 - 161 = 600 + 1031.25 - 140 - 161 = 1330.25
    const femaleBmr = calculateBmr({
      sex: 'female',
      weightKg: 60,
      heightCm: 165,
      ageYears: 28,
    });
    expect(femaleBmr).toBeCloseTo(1330.25, 5);

    // other = average of male and female for identical stats
    const otherSameStats = calculateBmr({
      sex: 'other',
      weightKg: 70,
      heightCm: 175,
      ageYears: 30,
    });
    const femaleSameStats = calculateBmr({
      sex: 'female',
      weightKg: 70,
      heightCm: 175,
      ageYears: 30,
    });
    expect(otherSameStats).toBeCloseTo((maleBmr + femaleSameStats) / 2, 5);
  });

  it('applies every activity factor cleanly for TDEE', () => {
    const bmr = 1600;
    expect(calculateTdee(bmr, 'sedentary')).toBeCloseTo(
      1600 * ACTIVITY_FACTORS.sedentary,
      5,
    );
    expect(calculateTdee(bmr, 'light')).toBeCloseTo(1600 * ACTIVITY_FACTORS.light, 5);
    expect(calculateTdee(bmr, 'moderate')).toBeCloseTo(
      1600 * ACTIVITY_FACTORS.moderate,
      5,
    );
    expect(calculateTdee(bmr, 'active')).toBeCloseTo(1600 * ACTIVITY_FACTORS.active, 5);
    expect(calculateTdee(bmr, 'very_active')).toBeCloseTo(
      1600 * ACTIVITY_FACTORS.very_active,
      5,
    );
  });

  it('rejects non-positive weight or height', () => {
    expect(() =>
      calculateBmr({ sex: 'male', weightKg: 0, heightCm: 175, ageYears: 25 }),
    ).toThrow(RangeError);
    expect(() =>
      calculateBmr({ sex: 'female', weightKg: 60, heightCm: -10, ageYears: 25 }),
    ).toThrow(RangeError);
  });
});

describe('Goal adjustments, pace capping, and calorie floors', () => {
  it('subtracts 7700 kcal/kg/week for lose and adds for gain', () => {
    const lose = computeNutritionTargets({
      sex: 'male',
      weightKg: 80,
      heightCm: 180,
      ageYears: 30,
      activityLevel: 'moderate',
      goal: 'lose',
      weeklyPaceKg: 0.5, // 550 kcal/day deficit, below 0.8 kg/wk (1%) cap
    });
    expect(lose.wasPaceCapped).toBe(false);
    expect(lose.effectivePaceKg).toBe(0.5);
    expect(lose.calorieTarget).toBe(lose.tdee - 550);

    const gain = computeNutritionTargets({
      sex: 'male',
      weightKg: 80,
      heightCm: 180,
      ageYears: 30,
      activityLevel: 'moderate',
      goal: 'gain',
      weeklyPaceKg: 0.5,
    });
    expect(gain.calorieTarget).toBe(gain.tdee + 550);

    const maintain = computeNutritionTargets({
      sex: 'male',
      weightKg: 80,
      heightCm: 180,
      ageYears: 30,
      activityLevel: 'moderate',
      goal: 'maintain',
      weeklyPaceKg: 0.5, // ignored for maintain
    });
    expect(maintain.effectivePaceKg).toBe(0);
    expect(maintain.calorieTarget).toBe(maintain.tdee);
  });

  it('caps weekly pace at 1% of body weight per week for large paces', () => {
    // 60 kg -> max safe pace = 0.60 kg/week -> 660 kcal/day
    expect(getMaxSafeWeeklyPaceKg(60)).toBe(0.6);

    const result = computeNutritionTargets({
      sex: 'male',
      weightKg: 60,
      heightCm: 170,
      ageYears: 28,
      activityLevel: 'moderate',
      goal: 'lose',
      weeklyPaceKg: 2.0,
    });

    expect(result.wasPaceCapped).toBe(true);
    expect(result.effectivePaceKg).toBe(0.6);
    expect(result.calorieTarget).toBe(result.tdee - 660);
  });

  it('raises auto-computed targets to safe calorie floors (1200 female, 1500 male/other)', () => {
    // Very low weight + sedentary + lose goal triggers floor
    const female = computeNutritionTargets({
      sex: 'female',
      weightKg: 42,
      heightCm: 152,
      ageYears: 55,
      activityLevel: 'sedentary',
      goal: 'lose',
      weeklyPaceKg: 0.5,
    });
    expect(female.floorCalories).toBe(CALORIE_FLOORS.female);
    expect(female.calorieTarget).toBe(1200);
    expect(female.wasRaisedToFloor).toBe(true);
    expect(female.isBelowFloor).toBe(false);

    const male = computeNutritionTargets({
      sex: 'male',
      weightKg: 45,
      heightCm: 160,
      ageYears: 60,
      activityLevel: 'sedentary',
      goal: 'lose',
      weeklyPaceKg: 0.5,
    });
    expect(male.floorCalories).toBe(CALORIE_FLOORS.male);
    expect(male.calorieTarget).toBe(1500);
    expect(male.wasRaisedToFloor).toBe(true);
    expect(male.isBelowFloor).toBe(false);

    const other = computeNutritionTargets({
      sex: 'other',
      weightKg: 45,
      heightCm: 160,
      ageYears: 60,
      activityLevel: 'sedentary',
      goal: 'lose',
      weeklyPaceKg: 0.5,
    });
    expect(other.floorCalories).toBe(1500);
    expect(other.calorieTarget).toBe(1500);
    expect(other.wasRaisedToFloor).toBe(true);
  });

  it('flags manual calorie overrides below the safe floor', () => {
    expect(checkCalorieFloor(1199, 'female')).toEqual({
      floorCalories: 1200,
      isBelowFloor: true,
    });
    expect(checkCalorieFloor(1200, 'female')).toEqual({
      floorCalories: 1200,
      isBelowFloor: false,
    });
    expect(checkCalorieFloor(1499, 'male')).toEqual({
      floorCalories: 1500,
      isBelowFloor: true,
    });
    expect(checkCalorieFloor(1499, 'other')).toEqual({
      floorCalories: 1500,
      isBelowFloor: true,
    });

    const overridden = computeNutritionTargets({
      sex: 'female',
      weightKg: 65,
      heightCm: 165,
      ageYears: 28,
      activityLevel: 'moderate',
      goal: 'lose',
      weeklyPaceKg: 0.5,
      calorieOverride: 1100,
    });
    expect(overridden.calorieTarget).toBe(1100);
    expect(overridden.isBelowFloor).toBe(true);
    expect(overridden.wasRaisedToFloor).toBe(false);
  });
});

describe('Macro, water, and BMI calculations', () => {
  it('computes 1.6 g/kg protein for lose/gain and 1.2 g/kg for maintain, 25% fat, remainder carbs', () => {
    const loseMacros = calculateMacrosFromCalories({
      calorieTarget: 2000,
      weightKg: 75,
      goal: 'lose',
    });
    // protein: 75 * 1.6 = 120 g (480 kcal)
    // fat: (2000 * 0.25) / 9 = 55.55 -> 56 g (504 kcal)
    // carbs: (2000 - 480 - 504) / 4 = 1016 / 4 = 254 g
    expect(loseMacros.proteinTargetG).toBe(120);
    expect(loseMacros.fatTargetG).toBe(56);
    expect(loseMacros.carbTargetG).toBe(254);

    const maintainMacros = calculateMacrosFromCalories({
      calorieTarget: 2000,
      weightKg: 75,
      goal: 'maintain',
    });
    // protein: 75 * 1.2 = 90 g (360 kcal)
    // fat: 56 g (504 kcal)
    // carbs: (2000 - 360 - 504) / 4 = 284 g
    expect(maintainMacros.proteinTargetG).toBe(90);
    expect(maintainMacros.fatTargetG).toBe(56);
    expect(maintainMacros.carbTargetG).toBe(284);
  });

  it('never returns negative carbs on extreme calorie overrides', () => {
    const extreme = calculateMacrosFromCalories({
      calorieTarget: 600,
      weightKg: 100,
      goal: 'lose',
    });
    expect(extreme.carbTargetG).toBe(0);
  });

  it('computes water target at 35 ml/kg rounded to nearest 250 ml', () => {
    // 70 * 35 = 2450 -> 2500
    expect(calculateWaterTargetMl(70)).toBe(2500);
    // 60 * 35 = 2100 -> 2000
    expect(calculateWaterTargetMl(60)).toBe(2000);
    // 82 * 35 = 2870 -> 2750
    expect(calculateWaterTargetMl(82)).toBe(2750);
    // very low weight edge case
    expect(calculateWaterTargetMl(30)).toBe(1000);
  });

  it('computes BMI rounded to 1 decimal place', () => {
    // 70 / (1.75^2) = 22.857... -> 22.9
    expect(calculateBmi(70, 175)).toBe(22.9);
  });
});

describe('Age calculation and minor boundary cases', () => {
  it('handles exact 18th birthday boundary accurately', () => {
    const ref = new Date(2026, 11, 14); // Dec 14, 2026 (local)
    expect(calculateAge('2008-12-14', ref)).toBe(18);
    expect(isAdult('2008-12-14', ref)).toBe(true);

    // One day before 18th birthday -> 17
    expect(calculateAge('2008-12-15', ref)).toBe(17);
    expect(isAdult('2008-12-15', ref)).toBe(false);

    // One day after 18th birthday -> 18
    expect(calculateAge('2008-12-13', ref)).toBe(18);
    expect(isAdult('2008-12-13', ref)).toBe(true);
  });

  it('handles leap-day birthdays accurately', () => {
    const beforeLeap = new Date(2026, 1, 28); // Feb 28, 2026
    expect(calculateAge('2008-02-29', beforeLeap)).toBe(17);
    expect(isAdult('2008-02-29', beforeLeap)).toBe(false);

    const afterLeap = new Date(2026, 2, 1); // Mar 1, 2026
    expect(calculateAge('2008-02-29', afterLeap)).toBe(18);
    expect(isAdult('2008-02-29', afterLeap)).toBe(true);
  });

  it('throws for future or invalid birth dates', () => {
    const ref = new Date(2026, 11, 14);
    expect(() => calculateAge('2027-01-01', ref)).toThrow(RangeError);
    expect(() => calculateAge('2026-02-30', ref)).toThrow(RangeError);
  });
});

describe('Unit conversions', () => {
  it('converts kg <-> lb', () => {
    expect(kgToLb(70)).toBe(154.3);
    expect(lbToKg(154.3)).toBeCloseTo(69.99, 2);
    expect(lbToKg(220.46)).toBe(100);
  });

  it('converts cm <-> ft/in without 12-inch overflow', () => {
    expect(cmToFtIn(175)).toEqual({ feet: 5, inches: 9 });
    // 182.88 cm = 72 inches = 6 ft 0 in (never 5 ft 12 in)
    expect(cmToFtIn(182.88)).toEqual({ feet: 6, inches: 0 });
    expect(ftInToCm(5, 9)).toBe(175.3);
  });

  it('converts ml <-> fl oz', () => {
    expect(mlToFlOz(2500)).toBe(85);
    expect(flOzToMl(85)).toBe(2514);
  });
});
