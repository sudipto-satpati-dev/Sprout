'use client';

import {
  CheckCircle2,
  Dumbbell,
  Footprints,
  Laptop,
  Zap,
  Activity,
  type LucideIcon,
} from 'lucide-react';
import type { OnboardingDraft } from '@/features/onboarding/schemas';
import type { ActivityLevel } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface StepLifestyleProps {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const ACTIVITY_OPTIONS: {
  value: ActivityLevel;
  title: string;
  subtitle: string;
  icon: LucideIcon;
}[] = [
  {
    value: 'sedentary',
    title: 'Sedentary',
    subtitle: 'Desk job, little exercise',
    icon: Laptop,
  },
  {
    value: 'light',
    title: 'Lightly active',
    subtitle: 'Light walks or exercise 1–2 days/week',
    icon: Footprints,
  },
  {
    value: 'moderate',
    title: 'Moderately active',
    subtitle: 'Moderate workouts 3–5 days/week',
    icon: Activity,
  },
  {
    value: 'active',
    title: 'Very active',
    subtitle: 'Hard exercise 6–7 days/week',
    icon: Dumbbell,
  },
  {
    value: 'very_active',
    title: 'Athlete',
    subtitle: 'Intense daily training or physical job',
    icon: Zap,
  },
];

const GYM_DAYS = [0, 1, 2, 3, 4, 5, 6, 7];

export function StepLifestyle({ draft, onChange }: StepLifestyleProps) {
  return (
    <div className="space-y-6">
      <h1 className="text-[28px] font-bold leading-[36px] tracking-[-0.01em] text-foreground">
        How active are you?
      </h1>

      <div role="radiogroup" aria-label="Activity level" className="space-y-3">
        {ACTIVITY_OPTIONS.map(({ value, title, subtitle, icon: Icon }) => {
          const active = draft.activityLevel === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ activityLevel: value })}
              className={cn(
                'flex w-full items-center gap-3.5 rounded-[20px] border-2 p-4 text-left transition-all active:scale-[0.98] ambient-card',
                active
                  ? 'border-emerald bg-primary-soft'
                  : 'border-transparent bg-card hover:bg-muted/40',
              )}
            >
              <div
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-foreground">{title}</p>
                <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
              </div>
              {active ? (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-brand-text"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">
          Planned gym days per week
        </h2>
        <div
          role="radiogroup"
          aria-label="Planned gym days per week"
          className="grid grid-cols-8 gap-1 rounded-full border border-border/50 bg-card p-1.5 ambient-card"
        >
          {GYM_DAYS.map((day) => {
            const active = draft.plannedGymDays === day;
            return (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ plannedGymDays: day })}
                className={cn(
                  'h-11 rounded-full text-sm font-semibold transition-all active:scale-95',
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
