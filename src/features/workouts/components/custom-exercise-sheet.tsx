'use client';

import { Loader2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createCustomExerciseWithOffline } from '@/features/workouts/queries';
import { customExerciseSchema } from '@/features/workouts/schemas';
import { formatEquipmentLabel, formatMuscleLabel } from '@/lib/nutrition';
import type { Exercise } from '@/types';

const MUSCLE_OPTIONS = [
  'chest',
  'back',
  'legs',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'core',
  'glutes',
  'calves',
  'cardio',
  'full_body',
] as const;

const EQUIPMENT_OPTIONS = [
  'barbell',
  'dumbbell',
  'machine',
  'bodyweight',
  'cable',
  'band',
  'kettlebell',
  'cardio_machine',
  'other',
] as const;

interface CustomExerciseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  onCreated: (exercise: Exercise) => void;
}

export function CustomExerciseSheet({
  open,
  onOpenChange,
  userId,
  onCreated,
}: CustomExerciseSheetProps) {
  const [name, setName] = useState('');
  const [primaryMuscle, setPrimaryMuscle] =
    useState<(typeof MUSCLE_OPTIONS)[number]>('chest');
  const [equipment, setEquipment] =
    useState<(typeof EQUIPMENT_OPTIONS)[number]>('dumbbell');
  const [isCardio, setIsCardio] = useState(false);
  const [met, setMet] = useState('5.0');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedMet = met.trim() ? Number(met) : null;
    const validation = customExerciseSchema.safeParse({
      name,
      primary_muscle: primaryMuscle,
      secondary_muscles: [],
      equipment,
      is_cardio: isCardio,
      met: parsedMet,
      instructions: instructions.trim() || null,
    });

    if (!validation.success) {
      setError(
        validation.error.issues[0]?.message ?? 'Please check the exercise details',
      );
      return;
    }

    setSubmitting(true);
    try {
      const { exercise } = await createCustomExerciseWithOffline(userId, validation.data);
      setName('');
      setInstructions('');
      setError(null);
      onCreated(exercise);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save custom exercise');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Create custom exercise"
      onClose={() => onOpenChange(false)}
      zIndexClassName="z-[70]"
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Create custom exercise</h2>
            <p className="text-xs text-muted-foreground">
              Private to your workout library
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close custom exercise sheet"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="custom-ex-name"
              className="text-xs font-semibold text-foreground"
            >
              Exercise name
            </label>
            <Input
              id="custom-ex-name"
              placeholder="e.g. Cable Chest Press"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="custom-ex-muscle"
                className="text-xs font-semibold text-foreground"
              >
                Primary muscle
              </label>
              <select
                id="custom-ex-muscle"
                value={primaryMuscle}
                onChange={(e) => {
                  const val = e.target.value as (typeof MUSCLE_OPTIONS)[number];
                  setPrimaryMuscle(val);
                  if (val === 'cardio') {
                    setIsCardio(true);
                    setMet('7.5');
                  }
                }}
                className="h-12 w-full rounded-[14px] border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {MUSCLE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {formatMuscleLabel(m)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="custom-ex-equipment"
                className="text-xs font-semibold text-foreground"
              >
                Equipment
              </label>
              <select
                id="custom-ex-equipment"
                value={equipment}
                onChange={(e) =>
                  setEquipment(e.target.value as (typeof EQUIPMENT_OPTIONS)[number])
                }
                className="h-12 w-full rounded-[14px] border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {EQUIPMENT_OPTIONS.map((eq) => (
                  <option key={eq} value={eq}>
                    {formatEquipmentLabel(eq)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div className="space-y-1.5">
              <label
                htmlFor="custom-ex-met"
                className="text-xs font-semibold text-foreground"
              >
                MET intensity
              </label>
              <Input
                id="custom-ex-met"
                type="number"
                step="0.5"
                min="1"
                max="25"
                value={met}
                onChange={(e) => setMet(e.target.value)}
              />
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isCardio}
              onClick={() => setIsCardio((prev) => !prev)}
              className="flex h-12 items-center justify-between rounded-[14px] border border-input bg-card px-3.5 text-sm font-medium text-foreground"
            >
              <span>Cardio timer</span>
              <span
                className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                  isCardio ? 'bg-emerald' : 'bg-muted'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    isCardio ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="custom-ex-instructions"
              className="text-xs font-semibold text-foreground"
            >
              Notes / cues (optional)
            </label>
            <Input
              id="custom-ex-instructions"
              placeholder="Keep shoulder blades pinched..."
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>

          {error ? (
            <p className="rounded-[12px] bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save exercise
          </Button>
        </form>
      </div>
    </BottomSheetBackdrop>
  );
}
