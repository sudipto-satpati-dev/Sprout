'use client';

import { AlertTriangle, Droplets, Pencil, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { OnboardingDraft } from '@/features/onboarding/schemas';
import {
  checkCalorieFloor,
  flOzToMl,
  mlToFlOz,
  type NutritionTargetsResult,
} from '@/lib/nutrition';

interface StepYourPlanProps {
  draft: OnboardingDraft;
  computed: NutritionTargetsResult;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

export function StepYourPlan({ draft, computed, onChange }: StepYourPlanProps) {
  const [editing, setEditing] = useState(false);
  const isImperial = draft.unitSystem === 'imperial';

  const calories = draft.customOverrides.calorieTarget ?? computed.calorieTarget;
  const proteinG = draft.customOverrides.proteinTargetG ?? computed.proteinTargetG;
  const carbsG = draft.customOverrides.carbTargetG ?? computed.carbTargetG;
  const fatG = draft.customOverrides.fatTargetG ?? computed.fatTargetG;
  const waterMl = draft.customOverrides.waterTargetMl ?? computed.waterTargetMl;

  const { floorCalories, isBelowFloor } = checkCalorieFloor(calories, draft.sex);
  const hasCustomEdits = Object.values(draft.customOverrides).some(
    (v) => v !== undefined,
  );

  // Macro ring geometry (r = 48, circumference ≈ 301.59)
  const circumference = 2 * Math.PI * 48;
  const totalMacroKcal = Math.max(1, proteinG * 4 + carbsG * 4 + fatG * 9);
  const proteinArc = ((proteinG * 4) / totalMacroKcal) * circumference;
  const carbsArc = ((carbsG * 4) / totalMacroKcal) * circumference;
  const fatArc = ((fatG * 9) / totalMacroKcal) * circumference;

  function updateOverride(
    key: keyof OnboardingDraft['customOverrides'],
    nextValue: number,
  ) {
    if (!Number.isFinite(nextValue)) return;
    onChange({
      customOverrides: {
        ...draft.customOverrides,
        [key]: Math.max(0, Math.round(nextValue)),
      },
    });
  }

  function resetOverrides() {
    onChange({ customOverrides: {} });
    setEditing(false);
  }

  const waterDisplay = isImperial
    ? `${mlToFlOz(waterMl)} fl oz`
    : `${(waterMl / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[28px] font-bold leading-[36px] tracking-[-0.01em] text-foreground">
          Your daily plan
        </h1>
        {hasCustomEdits ? (
          <button
            type="button"
            onClick={resetOverrides}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-brand-text hover:bg-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Reset
          </button>
        ) : null}
      </div>

      {/* Hero Card: Calories & Macros */}
      <Card className="relative p-5">
        <button
          type="button"
          aria-label={editing ? 'Done editing targets' : 'Edit daily targets'}
          onClick={() => setEditing((prev) => !prev)}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Pencil className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <div className="pt-1 text-center">
          <div className="flex items-baseline justify-center gap-1.5">
            <span className="text-[36px] font-bold leading-[44px] tracking-[-0.02em] text-foreground">
              {calories.toLocaleString()}
            </span>
            <span className="text-sm text-muted-foreground">kcal / day</span>
          </div>
        </div>

        {/* Circular Macro Breakdown Ring */}
        <div className="my-5 flex justify-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <svg
              aria-hidden="true"
              className="h-full w-full -rotate-90"
              viewBox="0 0 120 120"
            >
              <circle
                className="stroke-muted"
                cx="60"
                cy="60"
                fill="none"
                r="48"
                strokeWidth="11"
              />
              <circle
                className="stroke-macro-protein"
                cx="60"
                cy="60"
                fill="none"
                r="48"
                strokeDasharray={`${Math.max(0, proteinArc - 4)} ${circumference}`}
                strokeDashoffset="0"
                strokeLinecap="round"
                strokeWidth="11"
              />
              <circle
                className="stroke-macro-carbs"
                cx="60"
                cy="60"
                fill="none"
                r="48"
                strokeDasharray={`${Math.max(0, carbsArc - 4)} ${circumference}`}
                strokeDashoffset={-proteinArc}
                strokeLinecap="round"
                strokeWidth="11"
              />
              <circle
                className="stroke-macro-fat"
                cx="60"
                cy="60"
                fill="none"
                r="48"
                strokeDasharray={`${Math.max(0, fatArc - 4)} ${circumference}`}
                strokeDashoffset={-(proteinArc + carbsArc)}
                strokeLinecap="round"
                strokeWidth="11"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium text-muted-foreground">
                Daily target
              </span>
              <span className="mt-0.5 text-sm font-semibold text-foreground">
                {draft.goal === 'lose'
                  ? 'Steady deficit'
                  : draft.goal === 'gain'
                    ? 'Lean surplus'
                    : 'Balanced'}
              </span>
            </div>
          </div>
        </div>

        {/* 3-Column Macro Breakdown */}
        <div className="grid grid-cols-3 gap-2 border-t border-border/60 pt-3">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-[44px] flex-col items-center rounded-xl px-1 py-2 transition-colors hover:bg-muted"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-macro-protein" />
              <span className="text-xs font-medium text-muted-foreground">Protein</span>
            </div>
            <span className="mt-1 text-base font-semibold text-foreground">
              {proteinG} g
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-[44px] flex-col items-center rounded-xl px-1 py-2 transition-colors hover:bg-muted"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-macro-carbs" />
              <span className="text-xs font-medium text-muted-foreground">Carbs</span>
            </div>
            <span className="mt-1 text-base font-semibold text-foreground">
              {carbsG} g
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-[44px] flex-col items-center rounded-xl px-1 py-2 transition-colors hover:bg-muted"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-macro-fat" />
              <span className="text-xs font-medium text-muted-foreground">Fat</span>
            </div>
            <span className="mt-1 text-base font-semibold text-foreground">{fatG} g</span>
          </button>
        </div>

        {editing ? (
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border/60 pt-4">
            <div>
              <label
                htmlFor="plan-edit-kcal"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Calories (kcal)
              </label>
              <Input
                id="plan-edit-kcal"
                type="number"
                inputMode="numeric"
                min={600}
                max={10000}
                value={calories}
                onChange={(e) =>
                  updateOverride(
                    'calorieTarget',
                    Number.parseInt(e.target.value || '0', 10),
                  )
                }
              />
            </div>
            <div>
              <label
                htmlFor="plan-edit-protein"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Protein (g)
              </label>
              <Input
                id="plan-edit-protein"
                type="number"
                inputMode="numeric"
                min={10}
                max={600}
                value={proteinG}
                onChange={(e) =>
                  updateOverride(
                    'proteinTargetG',
                    Number.parseInt(e.target.value || '0', 10),
                  )
                }
              />
            </div>
            <div>
              <label
                htmlFor="plan-edit-carbs"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Carbs (g)
              </label>
              <Input
                id="plan-edit-carbs"
                type="number"
                inputMode="numeric"
                min={0}
                max={1500}
                value={carbsG}
                onChange={(e) =>
                  updateOverride(
                    'carbTargetG',
                    Number.parseInt(e.target.value || '0', 10),
                  )
                }
              />
            </div>
            <div>
              <label
                htmlFor="plan-edit-fat"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Fat (g)
              </label>
              <Input
                id="plan-edit-fat"
                type="number"
                inputMode="numeric"
                min={10}
                max={400}
                value={fatG}
                onChange={(e) =>
                  updateOverride('fatTargetG', Number.parseInt(e.target.value || '0', 10))
                }
              />
            </div>
          </div>
        ) : null}
      </Card>

      {/* Safe Floor Info / Override Warning */}
      {isBelowFloor ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[16px] border border-macro-carbs/45 bg-macro-carbs/12 p-3.5"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-warning"
            strokeWidth={1.75}
          />
          <p className="text-sm leading-5 text-foreground">
            This is lower than the generally recommended {floorCalories.toLocaleString()}{' '}
            kcal minimum. Consider speaking to a health professional.
          </p>
        </div>
      ) : computed.wasRaisedToFloor &&
        draft.customOverrides.calorieTarget === undefined ? (
        <div className="flex items-start gap-3 rounded-[16px] border border-emerald/30 bg-primary-soft p-3.5">
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-brand-text"
            strokeWidth={1.75}
          />
          <p className="text-xs leading-5 text-foreground">
            We set your target to the safe minimum of {floorCalories.toLocaleString()}{' '}
            kcal / day to support healthy energy levels.
          </p>
        </div>
      ) : null}

      {/* Water Goal Card */}
      <Card className="flex items-center justify-between gap-4 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-soft text-sky">
            <Droplets className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Daily water goal</p>
            <p className="text-lg font-semibold text-foreground">{waterDisplay}</p>
          </div>
        </div>

        {editing ? (
          <div className="w-28">
            <Input
              aria-label={isImperial ? 'Water goal in fl oz' : 'Water goal in ml'}
              type="number"
              inputMode="numeric"
              step={isImperial ? 4 : 250}
              min={isImperial ? 16 : 500}
              max={isImperial ? 250 : 8000}
              value={isImperial ? mlToFlOz(waterMl) : waterMl}
              onChange={(e) => {
                const raw = Number.parseInt(e.target.value || '0', 10);
                updateOverride('waterTargetMl', isImperial ? flOzToMl(raw) : raw);
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            aria-label="Edit water goal"
            onClick={() => setEditing(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </Card>

      {/* Info & Disclaimer */}
      <div className="space-y-1.5 px-2 text-center">
        <p className="text-sm text-muted-foreground">
          Based on your details. You can change this anytime.
        </p>
        <p className="text-[11px] font-medium text-muted-foreground">
          Sprout gives general wellness guidance, not medical advice.
        </p>
      </div>
    </div>
  );
}
