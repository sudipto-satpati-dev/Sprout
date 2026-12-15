'use client';

import { AlertTriangle, ArrowLeft, Check, ChevronDown, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { goalsUpdateSchema } from '@/features/profile/schemas';
import {
  calculateAge,
  checkCalorieFloor,
  computeNutritionTargets,
  flOzToMl,
  getMaxSafeWeeklyPaceKg,
  kgToLb,
  lbToKg,
  mlToFlOz,
  type ActivityLevel,
  type Goal,
  type Sex,
} from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import type { Profile } from '@/types';

interface GoalsTargetsFormProps {
  profile: Profile;
}

const GOAL_TABS: { value: Goal; label: string }[] = [
  { value: 'lose', label: 'Lose weight' },
  { value: 'maintain', label: 'Maintain' },
  { value: 'gain', label: 'Gain muscle' },
];

const ACTIVITY_OPTIONS: { value: ActivityLevel; label: string }[] = [
  { value: 'sedentary', label: 'Sedentary • Little or no exercise' },
  { value: 'light', label: 'Lightly active • 1–2 workouts/wk' },
  { value: 'moderate', label: 'Moderately active • 3–5 workouts/wk' },
  { value: 'active', label: 'Very active • 6–7 workouts/wk' },
  { value: 'very_active', label: 'Athlete • Intense daily training' },
];

export function GoalsTargetsForm({ profile }: GoalsTargetsFormProps) {
  const router = useRouter();
  const isImperial = profile.unit_system === 'imperial';
  const sex: Sex = profile.sex ?? 'other';

  const initialWeight = Number(profile.start_weight_kg ?? 70);
  const initialTargetWeight = Number(profile.target_weight_kg ?? initialWeight);
  const initialGoal: Goal = profile.goal ?? 'maintain';
  const initialPace = Number(profile.weekly_pace_kg ?? 0.5);
  const initialActivity: ActivityLevel = profile.activity_level ?? 'moderate';

  const [goal, setGoal] = useState<Goal>(initialGoal);
  const [currentWeightKg, setCurrentWeightKg] = useState(initialWeight);
  const [targetWeightKg, setTargetWeightKg] = useState(initialTargetWeight);
  const [weeklyPaceKg, setWeeklyPaceKg] = useState(
    initialGoal === 'maintain' ? 0 : Math.max(0.25, initialPace),
  );
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(initialActivity);

  const [calorieTarget, setCalorieTarget] = useState(profile.calorie_target ?? 2000);
  const [proteinTargetG, setProteinTargetG] = useState(profile.protein_target_g ?? 120);
  const [carbTargetG, setCarbTargetG] = useState(profile.carb_target_g ?? 220);
  const [fatTargetG, setFatTargetG] = useState(profile.fat_target_g ?? 55);
  const [waterTargetMl, setWaterTargetMl] = useState(profile.water_target_ml ?? 2500);
  const [hideCalories, setHideCalories] = useState(Boolean(profile.hide_calories));

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const maxSafePaceKg = Math.max(
    0.25,
    Math.min(1.0, getMaxSafeWeeklyPaceKg(Math.max(25, currentWeightKg))),
  );
  const clampedPaceKg =
    goal === 'maintain' ? 0 : Math.min(Math.max(0.25, weeklyPaceKg), maxSafePaceKg);

  const { floorCalories, isBelowFloor } = checkCalorieFloor(calorieTarget, sex);

  function computeRecommended(overrides?: {
    nextGoal?: Goal;
    nextWeightKg?: number;
    nextPaceKg?: number;
    nextActivity?: ActivityLevel;
  }) {
    let ageYears = 28;
    if (profile.birth_date) {
      try {
        ageYears = Math.max(18, calculateAge(profile.birth_date));
      } catch {
        ageYears = 28;
      }
    }

    const activeGoal = overrides?.nextGoal ?? goal;
    const activeWeight = Math.max(25, overrides?.nextWeightKg ?? currentWeightKg);
    const activePace =
      activeGoal === 'maintain' ? 0 : (overrides?.nextPaceKg ?? clampedPaceKg);
    const activeActivity = overrides?.nextActivity ?? activityLevel;

    const result = computeNutritionTargets({
      sex,
      weightKg: activeWeight,
      heightCm: Math.max(90, Number(profile.height_cm ?? 170)),
      ageYears,
      activityLevel: activeActivity,
      goal: activeGoal,
      weeklyPaceKg: activePace,
    });

    setCalorieTarget(result.calorieTarget);
    setProteinTargetG(result.proteinTargetG);
    setCarbTargetG(result.carbTargetG);
    setFatTargetG(result.fatTargetG);
    setWaterTargetMl(result.waterTargetMl);
    setSaved(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaved(false);

    const parsed = goalsUpdateSchema.safeParse({
      goal,
      startWeightKg: Math.round(currentWeightKg * 100) / 100,
      targetWeightKg:
        goal === 'maintain'
          ? Math.round(currentWeightKg * 100) / 100
          : Math.round(targetWeightKg * 100) / 100,
      weeklyPaceKg: Math.round(clampedPaceKg * 100) / 100,
      activityLevel,
      calorieTarget,
      proteinTargetG,
      carbTargetG,
      fatTargetG,
      waterTargetMl,
      hideCalories,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check your target values.');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          goal: parsed.data.goal,
          start_weight_kg: parsed.data.startWeightKg,
          target_weight_kg: parsed.data.targetWeightKg,
          weekly_pace_kg: parsed.data.weeklyPaceKg,
          activity_level: parsed.data.activityLevel,
          calorie_target: parsed.data.calorieTarget,
          protein_target_g: parsed.data.proteinTargetG,
          carb_target_g: parsed.data.carbTargetG,
          fat_target_g: parsed.data.fatTargetG,
          water_target_ml: parsed.data.waterTargetMl,
          hide_calories: parsed.data.hideCalories,
        })
        .eq('id', profile.id);

      if (error) {
        setFormError(error.message);
        setSaving(false);
        return;
      }

      setSaving(false);
      setSaved(true);
      router.refresh();
    } catch {
      setFormError('Could not save your goals right now. Please try again.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-8" noValidate>
      <div className="flex items-center gap-2">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Goals &amp; targets
        </h2>
      </div>

      {formError ? (
        <div
          role="alert"
          className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
        >
          {formError}
        </div>
      ) : null}

      {/* Section 1: Your Goal */}
      <section aria-labelledby="goals-section-heading" className="space-y-3">
        <h3
          id="goals-section-heading"
          className="px-1 text-base font-semibold text-foreground"
        >
          Your goal
        </h3>

        <Card className="space-y-5 p-4">
          <div>
            <span className="mb-2 block text-xs font-medium text-muted-foreground">
              Goal type
            </span>
            <div
              role="radiogroup"
              aria-label="Goal type"
              className="grid grid-cols-3 gap-1.5 rounded-full bg-muted p-1"
            >
              {GOAL_TABS.map((tab) => {
                const active = goal === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setGoal(tab.value);
                      const nextPace =
                        tab.value === 'maintain'
                          ? 0
                          : Math.max(0.25, clampedPaceKg || 0.5);
                      setWeeklyPaceKg(nextPace);
                      computeRecommended({
                        nextGoal: tab.value,
                        nextPaceKg: nextPace,
                      });
                    }}
                    className={cn(
                      'min-h-[44px] rounded-full px-2 text-xs font-semibold transition-all',
                      active
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="goals-current-weight"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Current weight
              </label>
              <div className="relative">
                <Input
                  id="goals-current-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={isImperial ? kgToLb(currentWeightKg, 1) : currentWeightKg}
                  onChange={(e) => {
                    const raw = Number.parseFloat(e.target.value);
                    if (!Number.isFinite(raw)) return;
                    setCurrentWeightKg(isImperial ? lbToKg(raw) : raw);
                    setSaved(false);
                  }}
                  className="pr-10 font-semibold"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                  {isImperial ? 'lb' : 'kg'}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="goals-target-weight"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Target weight
              </label>
              <div className="relative">
                <Input
                  id="goals-target-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  disabled={goal === 'maintain'}
                  value={
                    goal === 'maintain'
                      ? isImperial
                        ? kgToLb(currentWeightKg, 1)
                        : currentWeightKg
                      : isImperial
                        ? kgToLb(targetWeightKg, 1)
                        : targetWeightKg
                  }
                  onChange={(e) => {
                    const raw = Number.parseFloat(e.target.value);
                    if (!Number.isFinite(raw)) return;
                    setTargetWeightKg(isImperial ? lbToKg(raw) : raw);
                    setSaved(false);
                  }}
                  className="pr-10 font-semibold"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                  {isImperial ? 'lb' : 'kg'}
                </span>
              </div>
            </div>
          </div>

          {goal !== 'maintain' ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="goals-weekly-pace"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Weekly pace
                </label>
                <span className="text-sm font-semibold text-brand-text">
                  {isImperial
                    ? `${kgToLb(clampedPaceKg, 1)} lb / week`
                    : `${clampedPaceKg.toFixed(2).replace(/\.?0+$/, '')} kg / week`}
                </span>
              </div>
              <input
                id="goals-weekly-pace"
                type="range"
                min={0.25}
                max={maxSafePaceKg}
                step={0.05}
                value={clampedPaceKg}
                onChange={(e) => {
                  const next = Number.parseFloat(e.target.value);
                  setWeeklyPaceKg(next);
                  computeRecommended({ nextPaceKg: next });
                }}
                className="w-full accent-primary cursor-pointer"
              />
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>{isImperial ? '0.6 lb/wk' : '0.25 kg/wk'}</span>
                <span>
                  Max safe:{' '}
                  {isImperial
                    ? `${kgToLb(maxSafePaceKg, 1)} lb/wk`
                    : `${maxSafePaceKg} kg/wk`}
                </span>
              </div>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="goals-activity-level"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Activity level
            </label>
            <div className="relative">
              <select
                id="goals-activity-level"
                value={activityLevel}
                onChange={(e) => {
                  const next = e.target.value as ActivityLevel;
                  setActivityLevel(next);
                  computeRecommended({ nextActivity: next });
                }}
                className="flex min-h-[48px] w-full appearance-none rounded-[14px] border border-input bg-card pl-3.5 pr-10 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ACTIVITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </div>
        </Card>
      </section>

      {/* Section 2: Daily Targets */}
      <section aria-labelledby="targets-section-heading" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3
            id="targets-section-heading"
            className="text-base font-semibold text-foreground"
          >
            Daily targets
          </h3>
          <button
            type="button"
            onClick={() => computeRecommended()}
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold text-brand-text hover:underline"
          >
            Reset to recommended
          </button>
        </div>

        <Card className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="target-calories"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2 w-2 rounded-full bg-emerald" />
                Calories
              </label>
              <div className="relative">
                <Input
                  id="target-calories"
                  type="number"
                  inputMode="numeric"
                  value={calorieTarget}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value || '0', 10);
                    if (Number.isFinite(next)) setCalorieTarget(next);
                    setSaved(false);
                  }}
                  className="pr-12 font-semibold"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  kcal
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="target-protein"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2 w-2 rounded-full bg-macro-protein" />
                Protein
              </label>
              <div className="relative">
                <Input
                  id="target-protein"
                  type="number"
                  inputMode="numeric"
                  value={proteinTargetG}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value || '0', 10);
                    if (Number.isFinite(next)) setProteinTargetG(next);
                    setSaved(false);
                  }}
                  className="pr-9 font-semibold"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  g
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="target-carbs"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2 w-2 rounded-full bg-macro-carbs" />
                Carbs
              </label>
              <div className="relative">
                <Input
                  id="target-carbs"
                  type="number"
                  inputMode="numeric"
                  value={carbTargetG}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value || '0', 10);
                    if (Number.isFinite(next)) setCarbTargetG(next);
                    setSaved(false);
                  }}
                  className="pr-9 font-semibold"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  g
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="target-fat"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
              >
                <span className="h-2 w-2 rounded-full bg-macro-fat" />
                Fat
              </label>
              <div className="relative">
                <Input
                  id="target-fat"
                  type="number"
                  inputMode="numeric"
                  value={fatTargetG}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value || '0', 10);
                    if (Number.isFinite(next)) setFatTargetG(next);
                    setSaved(false);
                  }}
                  className="pr-9 font-semibold"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  g
                </span>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="target-water"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <span className="h-2 w-2 rounded-full bg-sky" />
              Water target
            </label>
            <div className="relative">
              <Input
                id="target-water"
                type="number"
                inputMode="numeric"
                step={isImperial ? 4 : 250}
                value={isImperial ? mlToFlOz(waterTargetMl) : waterTargetMl}
                onChange={(e) => {
                  const next = Number.parseInt(e.target.value || '0', 10);
                  if (Number.isFinite(next)) {
                    setWaterTargetMl(isImperial ? flOzToMl(next) : next);
                  }
                  setSaved(false);
                }}
                className="pr-14 font-semibold"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                {isImperial ? 'fl oz' : 'ml'}
              </span>
            </div>
          </div>

          {isBelowFloor ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[14px] border border-macro-carbs/45 bg-macro-carbs/12 p-3.5"
            >
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-warning"
                strokeWidth={1.75}
              />
              <p className="text-sm leading-5 text-foreground">
                This is lower than generally recommended ({floorCalories.toLocaleString()}{' '}
                kcal minimum). Consider speaking to a health professional.
              </p>
            </div>
          ) : null}
        </Card>
      </section>

      {/* Section 3: Display Preference */}
      <section aria-labelledby="display-pref-heading" className="space-y-3">
        <h3
          id="display-pref-heading"
          className="px-1 text-base font-semibold text-foreground"
        >
          Display preference
        </h3>
        <Card className="p-4">
          <div className="flex min-h-[44px] items-center justify-between gap-4">
            <div>
              <p className="text-base font-semibold text-foreground">
                Hide calorie numbers
              </p>
              <p className="text-sm text-muted-foreground">Focus on habits instead</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hideCalories}
              aria-label="Hide calorie numbers"
              onClick={() => {
                setHideCalories((prev) => !prev);
                setSaved(false);
              }}
              className={cn(
                'relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                hideCalories ? 'bg-primary' : 'bg-muted',
              )}
            >
              <span
                className={cn(
                  'pointer-events-none inline-block h-6 w-6 rounded-full bg-card shadow-sm transition-transform',
                  hideCalories ? 'translate-x-6' : 'translate-x-0',
                )}
              />
            </button>
          </div>
        </Card>
      </section>

      <p className="px-2 text-center text-[11px] font-medium text-muted-foreground">
        Sprout gives general wellness guidance, not medical advice.
      </p>

      <Button type="submit" disabled={saving} className="w-full fab-shadow">
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : saved ? (
          <>
            <Check className="h-4 w-4" />
            Saved
          </>
        ) : (
          'Save'
        )}
      </Button>
    </form>
  );
}
