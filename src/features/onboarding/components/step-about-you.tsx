'use client';

import { Calendar, Lock, ShieldAlert } from 'lucide-react';
import { Input } from '@/components/ui/input';
import type { OnboardingDraft } from '@/features/onboarding/schemas';
import {
  calculateAge,
  cmToFtIn,
  ftInToCm,
  kgToLb,
  lbToKg,
  type Sex,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface StepAboutYouProps {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

export function StepAboutYou({ draft, onChange }: StepAboutYouProps) {
  const isFtHeight = draft.heightUnit === 'ft';
  const isLbWeight = draft.weightUnit === 'lb';
  const { feet, inches } = cmToFtIn(draft.heightCm);
  const weightLb = kgToLb(draft.startWeightKg, 1);

  let age: number | null = null;
  let birthDateValid = false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate)) {
    try {
      age = calculateAge(draft.birthDate);
      birthDateValid = true;
    } catch {
      birthDateValid = false;
    }
  }
  const isUnder18 = birthDateValid && age !== null && age < 18;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[28px] font-bold leading-[36px] tracking-[-0.01em] text-foreground">
          Tell us about you
        </h1>
      </div>

      {/* Sex Segmented Control */}
      <div className="space-y-2">
        <span className="block text-sm font-semibold text-foreground">Sex</span>
        <div
          role="radiogroup"
          aria-label="Sex"
          className="grid grid-cols-3 gap-1 rounded-full bg-card p-1.5 ambient-card border border-border/50"
        >
          {SEX_OPTIONS.map((option) => {
            const active = draft.sex === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ sex: option.value })}
                className={cn(
                  'h-11 rounded-full text-sm font-semibold transition-all active:scale-95',
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Date of Birth */}
      <div className="space-y-2">
        <label
          htmlFor="onboarding-dob"
          className="block text-sm font-semibold text-foreground"
        >
          Date of birth
        </label>
        <div className="relative flex items-center">
          <Calendar
            aria-hidden="true"
            className="pointer-events-none absolute left-4 h-5 w-5 text-muted-foreground"
            strokeWidth={1.75}
          />
          <Input
            id="onboarding-dob"
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            min="1910-01-01"
            value={draft.birthDate}
            onChange={(e) => onChange({ birthDate: e.target.value })}
            className="pl-11"
          />
        </div>
        {isUnder18 ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-[16px] border border-macro-carbs/45 bg-macro-carbs/12 p-3.5 text-sm text-foreground"
          >
            <ShieldAlert
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-warning"
              strokeWidth={1.75}
            />
            <div className="space-y-1">
              <p className="font-semibold">Sprout is designed for adults (18+)</p>
              <p className="text-xs leading-5 text-muted-foreground">
                We don&apos;t generate calorie-deficit or weight-loss targets for anyone
                under 18. Please check back once you&apos;re 18, or double-check your
                birth date above.
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Height with Inline Unit Toggle */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="onboarding-height"
            className="block text-sm font-semibold text-foreground"
          >
            Height
          </label>
          <div
            role="group"
            aria-label="Height unit"
            className="flex items-center rounded-full bg-muted p-1"
          >
            <button
              type="button"
              onClick={() => onChange({ heightUnit: 'cm' })}
              className={cn(
                'min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-all',
                !isFtHeight
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              cm
            </button>
            <button
              type="button"
              onClick={() => onChange({ heightUnit: 'ft' })}
              className={cn(
                'min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-all',
                isFtHeight
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              ft / in
            </button>
          </div>
        </div>

        {!isFtHeight ? (
          <div className="relative flex items-center">
            <Input
              id="onboarding-height"
              type="number"
              inputMode="decimal"
              min={90}
              max={250}
              step={0.5}
              value={draft.heightCm || ''}
              onChange={(e) => {
                const next = Number.parseFloat(e.target.value);
                onChange({ heightCm: Number.isFinite(next) ? next : 0 });
              }}
              className="pr-12 text-base font-semibold"
            />
            <span className="pointer-events-none absolute right-4 text-xs font-medium text-muted-foreground">
              cm
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="relative flex items-center">
              <Input
                id="onboarding-height"
                aria-label="Height feet"
                type="number"
                inputMode="numeric"
                min={3}
                max={8}
                value={feet}
                onChange={(e) => {
                  const nextFeet = Number.parseInt(e.target.value || '0', 10);
                  onChange({
                    heightCm: ftInToCm(Math.max(0, nextFeet), inches),
                  });
                }}
                className="pr-10 text-base font-semibold"
              />
              <span className="pointer-events-none absolute right-4 text-xs font-medium text-muted-foreground">
                ft
              </span>
            </div>
            <div className="relative flex items-center">
              <Input
                aria-label="Height inches"
                type="number"
                inputMode="numeric"
                min={0}
                max={11}
                value={inches}
                onChange={(e) => {
                  const nextInches = Number.parseInt(e.target.value || '0', 10);
                  onChange({
                    heightCm: ftInToCm(feet, Math.min(11, Math.max(0, nextInches))),
                  });
                }}
                className="pr-10 text-base font-semibold"
              />
              <span className="pointer-events-none absolute right-4 text-xs font-medium text-muted-foreground">
                in
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Current Weight with Inline Unit Toggle */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="onboarding-weight"
            className="block text-sm font-semibold text-foreground"
          >
            Current weight
          </label>
          <div
            role="group"
            aria-label="Weight unit"
            className="flex items-center rounded-full bg-muted p-1"
          >
            <button
              type="button"
              onClick={() => onChange({ weightUnit: 'kg', unitSystem: 'metric' })}
              className={cn(
                'min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-all',
                !isLbWeight
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              kg
            </button>
            <button
              type="button"
              onClick={() => onChange({ weightUnit: 'lb', unitSystem: 'imperial' })}
              className={cn(
                'min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-all',
                isLbWeight
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              lb
            </button>
          </div>
        </div>

        <div className="relative flex items-center">
          <Input
            id="onboarding-weight"
            type="number"
            inputMode="decimal"
            step="0.1"
            min={isLbWeight ? 55 : 25}
            max={isLbWeight ? 880 : 400}
            value={
              isLbWeight
                ? draft.startWeightKg > 0
                  ? weightLb
                  : ''
                : draft.startWeightKg || ''
            }
            onChange={(e) => {
              const raw = Number.parseFloat(e.target.value);
              if (!Number.isFinite(raw)) {
                onChange({ startWeightKg: 0 });
                return;
              }
              onChange({
                startWeightKg: isLbWeight ? lbToKg(raw) : raw,
              });
            }}
            className="pr-12 text-base font-semibold"
          />
          <span className="pointer-events-none absolute right-4 text-xs font-medium text-muted-foreground">
            {isLbWeight ? 'lb' : 'kg'}
          </span>
        </div>
      </div>

      <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
        Used only to calculate your daily targets.
      </p>
    </div>
  );
}
