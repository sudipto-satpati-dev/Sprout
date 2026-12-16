'use client';

import { ArrowLeft, Loader2, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StepAboutYou } from '@/features/onboarding/components/step-about-you';
import { StepFoodPreferences } from '@/features/onboarding/components/step-food-preferences';
import { StepGoal } from '@/features/onboarding/components/step-goal';
import { StepLifestyle } from '@/features/onboarding/components/step-lifestyle';
import { StepYourPlan } from '@/features/onboarding/components/step-your-plan';
import {
  DEFAULT_ONBOARDING_DRAFT,
  onboardingSubmitSchema,
  type OnboardingDraft,
} from '@/features/onboarding/schemas';
import {
  calculateAge,
  computeNutritionTargets,
  getUserLocalDate,
  isAdult,
} from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

const DRAFT_STORAGE_KEY = 'sprout.onboarding.draft.v1';
const emptySubscribe = () => () => {};

function loadSavedDraft(userId: string): OnboardingDraft {
  if (typeof window === 'undefined') return DEFAULT_ONBOARDING_DRAFT;
  try {
    const raw = window.sessionStorage.getItem(`${DRAFT_STORAGE_KEY}.${userId}`);
    if (!raw) return DEFAULT_ONBOARDING_DRAFT;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    const fallbackHeightUnit =
      parsed.heightUnit ?? (parsed.unitSystem === 'imperial' ? 'ft' : 'cm');
    const fallbackWeightUnit =
      parsed.weightUnit ?? (parsed.unitSystem === 'imperial' ? 'lb' : 'kg');
    return {
      ...DEFAULT_ONBOARDING_DRAFT,
      ...parsed,
      heightUnit: fallbackHeightUnit,
      weightUnit: fallbackWeightUnit,
      customOverrides: {
        ...DEFAULT_ONBOARDING_DRAFT.customOverrides,
        ...(parsed.customOverrides ?? {}),
      },
    };
  } catch {
    return DEFAULT_ONBOARDING_DRAFT;
  }
}

interface OnboardingWizardProps {
  userId: string;
}

export function OnboardingWizard({ userId }: OnboardingWizardProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  if (!mounted) {
    return (
      <div className="flex min-h-dvh flex-col justify-between px-4 py-4 safe-top safe-bottom">
        <div className="space-y-6 pt-2">
          <Skeleton className="h-6 w-full rounded-full" />
          <Skeleton className="h-9 w-52" />
          <Skeleton className="h-14 w-full rounded-full" />
          <Skeleton className="h-14 w-full rounded-[14px]" />
          <Skeleton className="h-14 w-full rounded-[14px]" />
          <Skeleton className="h-14 w-full rounded-[14px]" />
        </div>
        <Skeleton className="h-[52px] w-full rounded-full" />
      </div>
    );
  }

  return <OnboardingWizardInner userId={userId} />;
}

function OnboardingWizardInner({ userId }: OnboardingWizardProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<OnboardingDraft>(() => loadSavedDraft(userId));
  const [stepError, setStepError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        `${DRAFT_STORAGE_KEY}.${userId}`,
        JSON.stringify(draft),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [draft, userId]);

  function updateDraft(patch: Partial<OnboardingDraft>) {
    setStepError(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  const computedPlan = useMemo(() => {
    let ageYears = 25;
    try {
      ageYears = Math.max(1, calculateAge(draft.birthDate));
    } catch {
      ageYears = 25;
    }

    return computeNutritionTargets({
      sex: draft.sex,
      weightKg: Math.max(25, draft.startWeightKg || 68),
      heightCm: Math.max(90, draft.heightCm || 168),
      ageYears,
      activityLevel: draft.activityLevel,
      goal: draft.goal,
      weeklyPaceKg: draft.goal === 'maintain' ? 0 : draft.weeklyPaceKg,
    });
  }, [
    draft.activityLevel,
    draft.birthDate,
    draft.goal,
    draft.heightCm,
    draft.sex,
    draft.startWeightKg,
    draft.weeklyPaceKg,
  ]);

  let isMinor = false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate)) {
    try {
      isMinor = !isAdult(draft.birthDate);
    } catch {
      isMinor = false;
    }
  }

  function validateCurrentStep(): boolean {
    if (draft.step === 1) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate)) {
        setStepError('Please enter a valid date of birth.');
        return false;
      }
      try {
        if (!isAdult(draft.birthDate)) {
          setStepError(
            'Sprout is designed for adults 18 and older, so onboarding cannot be completed yet.',
          );
          return false;
        }
      } catch {
        setStepError('Birth date cannot be in the future.');
        return false;
      }
      if (
        !Number.isFinite(draft.heightCm) ||
        draft.heightCm < 90 ||
        draft.heightCm > 250
      ) {
        setStepError('Enter a realistic height between 90 cm and 250 cm.');
        return false;
      }
      if (
        !Number.isFinite(draft.startWeightKg) ||
        draft.startWeightKg < 25 ||
        draft.startWeightKg > 400
      ) {
        setStepError('Enter a realistic current weight between 25 kg and 400 kg.');
        return false;
      }
    }

    if (draft.step === 2 && draft.goal !== 'maintain') {
      if (
        !Number.isFinite(draft.targetWeightKg) ||
        draft.targetWeightKg < 25 ||
        draft.targetWeightKg > 400
      ) {
        setStepError('Enter a realistic target weight.');
        return false;
      }
    }

    return true;
  }

  function handleNext() {
    if (!validateCurrentStep()) return;
    if (draft.step < 5) {
      updateDraft({ step: (draft.step + 1) as OnboardingDraft['step'] });
    }
  }

  function handleBack() {
    if (draft.step > 1) {
      updateDraft({ step: (draft.step - 1) as OnboardingDraft['step'] });
    }
  }

  async function handleFinish() {
    setStepError(null);

    const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

    const payload = {
      sex: draft.sex,
      birthDate: draft.birthDate,
      heightCm: Math.round(draft.heightCm * 10) / 10,
      startWeightKg: Math.round(draft.startWeightKg * 100) / 100,
      goal: draft.goal,
      targetWeightKg:
        draft.goal === 'maintain'
          ? Math.round(draft.startWeightKg * 100) / 100
          : Math.round(draft.targetWeightKg * 100) / 100,
      weeklyPaceKg:
        draft.goal === 'maintain'
          ? 0
          : Math.round(computedPlan.effectivePaceKg * 100) / 100,
      activityLevel: draft.activityLevel,
      diet: draft.diet,
      allergies: draft.allergies,
      cuisines: draft.cuisines,
      unitSystem: draft.unitSystem,
      calorieTarget: draft.customOverrides.calorieTarget ?? computedPlan.calorieTarget,
      proteinTargetG: draft.customOverrides.proteinTargetG ?? computedPlan.proteinTargetG,
      carbTargetG: draft.customOverrides.carbTargetG ?? computedPlan.carbTargetG,
      fatTargetG: draft.customOverrides.fatTargetG ?? computedPlan.fatTargetG,
      waterTargetMl: draft.customOverrides.waterTargetMl ?? computedPlan.waterTargetMl,
      timezone: detectedTimezone,
    };

    const parsed = onboardingSubmitSchema.safeParse(payload);
    if (!parsed.success) {
      setStepError(
        parsed.error.issues[0]?.message ?? 'Please review your details and try again.',
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          sex: parsed.data.sex,
          birth_date: parsed.data.birthDate,
          height_cm: parsed.data.heightCm,
          start_weight_kg: parsed.data.startWeightKg,
          goal: parsed.data.goal,
          target_weight_kg: parsed.data.targetWeightKg,
          weekly_pace_kg: parsed.data.weeklyPaceKg,
          activity_level: parsed.data.activityLevel,
          diet: parsed.data.diet,
          allergies: parsed.data.allergies,
          cuisines: parsed.data.cuisines,
          unit_system: parsed.data.unitSystem,
          calorie_target: parsed.data.calorieTarget,
          protein_target_g: parsed.data.proteinTargetG,
          carb_target_g: parsed.data.carbTargetG,
          fat_target_g: parsed.data.fatTargetG,
          water_target_ml: parsed.data.waterTargetMl,
          timezone: parsed.data.timezone,
          onboarded: true,
        })
        .eq('id', userId);

      if (error) {
        setStepError(error.message);
        setSaving(false);
        return;
      }

      // Seed initial weight_logs row from onboarding start_weight_kg
      const localDate = getUserLocalDate(parsed.data.timezone);
      await supabase.from('weight_logs').upsert(
        {
          user_id: userId,
          log_date: localDate,
          weight_kg: parsed.data.startWeightKg,
          note: 'Starting weight',
        },
        { onConflict: 'user_id,log_date' },
      );

      try {
        window.sessionStorage.removeItem(`${DRAFT_STORAGE_KEY}.${userId}`);
      } catch {
        // Ignore storage errors
      }

      router.replace('/today');
      router.refresh();
    } catch {
      setStepError('Could not save your plan right now. Please try again.');
      setSaving(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setConfirmLogoutOpen(false);
      router.replace('/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col px-4 pt-3 pb-10 safe-top safe-bottom">
      <div>
        {/* Top Progress Header */}
        <header className="pb-4 pt-1">
          <div className="mb-3 flex items-center justify-between gap-2">
            {draft.step > 1 ? (
              <button
                type="button"
                aria-label="Go back"
                onClick={handleBack}
                className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
              </button>
            ) : (
              <div className="w-11" aria-hidden="true" />
            )}

            <span className="text-xs font-semibold text-brand-text">
              Step {draft.step} of 5
            </span>

            {draft.step === 1 ? (
              <button
                type="button"
                aria-label="Log out"
                disabled={loggingOut}
                onClick={() => setConfirmLogoutOpen(true)}
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                {loggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            ) : (
              <div className="w-11" aria-hidden="true" />
            )}
          </div>

          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={5}
            aria-valuenow={draft.step}
            className="grid grid-cols-5 gap-1.5"
          >
            {[1, 2, 3, 4, 5].map((segment) => (
              <div
                key={segment}
                className={cn(
                  'h-1.5 rounded-full transition-colors duration-300',
                  segment <= draft.step ? 'bg-emerald' : 'bg-muted',
                )}
              />
            ))}
          </div>
        </header>

        {/* Step Body */}
        <main className="pb-3">
          {draft.step === 1 ? (
            <StepAboutYou draft={draft} onChange={updateDraft} />
          ) : draft.step === 2 ? (
            <StepGoal draft={draft} onChange={updateDraft} />
          ) : draft.step === 3 ? (
            <StepLifestyle draft={draft} onChange={updateDraft} />
          ) : draft.step === 4 ? (
            <StepFoodPreferences draft={draft} onChange={updateDraft} />
          ) : (
            <StepYourPlan draft={draft} computed={computedPlan} onChange={updateDraft} />
          )}

          {stepError ? (
            <div
              role="alert"
              className="mt-4 rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
            >
              {stepError}
            </div>
          ) : null}
        </main>
      </div>

      {/* Bottom Actions */}
      <footer className="mt-4 flex flex-col items-center gap-2 pt-2 pb-4">
        {draft.step < 5 ? (
          <Button
            type="button"
            disabled={draft.step === 1 && isMinor}
            onClick={handleNext}
            className="w-full fab-shadow"
          >
            Next
          </Button>
        ) : (
          <Button
            type="button"
            disabled={saving || isMinor}
            onClick={handleFinish}
            className="w-full fab-shadow"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving your plan...
              </>
            ) : (
              'Start my journey'
            )}
          </Button>
        )}

        {draft.step > 1 ? (
          <Button type="button" variant="ghost" onClick={handleBack}>
            Back
          </Button>
        ) : null}
      </footer>

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Log out of setup?"
        description="Your onboarding answers stay saved on this device until you sign back in."
        confirmLabel="Log out"
        loadingLabel="Logging out..."
        icon="logout"
        loading={loggingOut}
        onConfirm={handleLogout}
        onClose={() => setConfirmLogoutOpen(false)}
      />
    </div>
  );
}
