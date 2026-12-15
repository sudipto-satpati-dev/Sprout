'use client';

import {
  CheckCircle2,
  Dumbbell,
  Heart,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { OnboardingDraft } from '@/features/onboarding/schemas';
import { getMaxSafeWeeklyPaceKg, kgToLb, lbToKg, type Goal } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface StepGoalProps {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const GOAL_OPTIONS: {
  value: Goal;
  title: string;
  subtitle: string;
  icon: LucideIcon;
}[] = [
  {
    value: 'lose',
    title: 'Lose weight',
    subtitle: 'Steady, sustainable fat loss',
    icon: TrendingDown,
  },
  {
    value: 'maintain',
    title: 'Maintain weight',
    subtitle: 'Keep your current balance & energy',
    icon: Heart,
  },
  {
    value: 'gain',
    title: 'Build muscle / gain',
    subtitle: 'Fuel strength & lean mass',
    icon: Dumbbell,
  },
];

export function StepGoal({ draft, onChange }: StepGoalProps) {
  const isImperial = draft.unitSystem === 'imperial';
  const maxSafePaceKg = Math.max(
    0.25,
    Math.min(1.0, getMaxSafeWeeklyPaceKg(Math.max(25, draft.startWeightKg))),
  );
  const clampedPaceKg = Math.min(Math.max(0.25, draft.weeklyPaceKg), maxSafePaceKg);

  const weightDiffKg = Math.abs(draft.startWeightKg - draft.targetWeightKg);
  const estimatedWeeks =
    draft.goal !== 'maintain' && clampedPaceKg > 0 && weightDiffKg > 0
      ? Math.max(1, Math.round(weightDiffKg / clampedPaceKg))
      : null;

  const displayPace = isImperial
    ? `${kgToLb(clampedPaceKg, 1)} lb / week`
    : `${clampedPaceKg.toFixed(2).replace(/\.?0+$/, '')} kg / week`;

  function handleGoalSelect(nextGoal: Goal) {
    let nextTarget = draft.targetWeightKg;
    if (nextGoal === 'maintain') {
      nextTarget = draft.startWeightKg;
    } else if (nextGoal === 'lose' && nextTarget >= draft.startWeightKg) {
      nextTarget = Math.max(30, Math.round((draft.startWeightKg - 5) * 10) / 10);
    } else if (nextGoal === 'gain' && nextTarget <= draft.startWeightKg) {
      nextTarget = Math.round((draft.startWeightKg + 4) * 10) / 10;
    }

    onChange({
      goal: nextGoal,
      targetWeightKg: nextTarget,
      weeklyPaceKg: nextGoal === 'maintain' ? 0 : clampedPaceKg,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          What&apos;s your goal?
        </h1>
      </div>

      {/* Goal Radio Cards */}
      <div role="radiogroup" aria-label="Goal selection" className="space-y-3">
        {GOAL_OPTIONS.map(({ value, title, subtitle, icon: Icon }) => {
          const active = draft.goal === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleGoalSelect(value)}
              className={cn(
                'flex w-full items-center gap-4 rounded-[20px] border-2 p-4 text-left transition-all active:scale-[0.99] ambient-card',
                active
                  ? 'border-emerald bg-primary-soft'
                  : 'border-transparent bg-card hover:bg-muted/40',
              )}
            >
              <div
                className={cn(
                  'flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-foreground">{title}</p>
                <p className="text-sm text-muted-foreground">{subtitle}</p>
              </div>
              <CheckCircle2
                aria-hidden="true"
                className={cn(
                  'h-5 w-5 shrink-0 text-brand-text transition-opacity',
                  active ? 'opacity-100' : 'opacity-0',
                )}
              />
            </button>
          );
        })}
      </div>

      {draft.goal === 'maintain' ? (
        <Card className="p-4 text-sm text-muted-foreground">
          Your daily calorie target will match your estimated maintenance energy so you
          can stay steady and energized.
        </Card>
      ) : (
        <>
          <div className="space-y-2">
            <label
              htmlFor="onboarding-target-weight"
              className="block text-sm font-semibold text-foreground"
            >
              Target weight
            </label>
            <div className="relative flex items-center">
              <Input
                id="onboarding-target-weight"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={isImperial ? 55 : 25}
                max={isImperial ? 880 : 400}
                value={
                  isImperial
                    ? draft.targetWeightKg > 0
                      ? kgToLb(draft.targetWeightKg, 1)
                      : ''
                    : draft.targetWeightKg || ''
                }
                onChange={(e) => {
                  const raw = Number.parseFloat(e.target.value);
                  if (!Number.isFinite(raw)) {
                    onChange({ targetWeightKg: 0 });
                    return;
                  }
                  onChange({
                    targetWeightKg: isImperial ? lbToKg(raw) : raw,
                  });
                }}
                className="pr-14 text-lg font-semibold"
              />
              <span className="pointer-events-none absolute right-3 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                {isImperial ? 'lb' : 'kg'}
              </span>
            </div>
          </div>

          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="onboarding-pace-slider"
                className="text-sm font-semibold text-foreground"
              >
                Weekly pace
              </label>
              <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-brand-text">
                {displayPace}
              </span>
            </div>

            <div className="space-y-1.5">
              <input
                id="onboarding-pace-slider"
                type="range"
                min={0.25}
                max={maxSafePaceKg}
                step={0.05}
                value={clampedPaceKg}
                onChange={(e) =>
                  onChange({ weeklyPaceKg: Number.parseFloat(e.target.value) })
                }
                className="w-full accent-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-medium text-muted-foreground">
                <span>{isImperial ? '0.6 lb/wk' : '0.25 kg/wk'}</span>
                <span>
                  Max safe:{' '}
                  {isImperial
                    ? `${kgToLb(maxSafePaceKg, 1)} lb/wk`
                    : `${maxSafePaceKg} kg/wk`}{' '}
                  (1%)
                </span>
              </div>
            </div>

            <div className="border-t border-border/60 pt-2.5 space-y-1">
              {estimatedWeeks ? (
                <p className="text-sm font-semibold text-foreground">
                  About {estimatedWeeks} {estimatedWeeks === 1 ? 'week' : 'weeks'} to
                  reach your goal
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Slow and steady is sustainable and easier to keep off.
              </p>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
