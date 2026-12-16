'use client';

import { Check, Minus, Plus, Sparkles, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import type { PantryItemView, RecipeView } from '@/features/cook/types';
import { computePantryDeductions, round1 } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { MealEnum } from '@/types';

interface FinishCookingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipe: RecipeView;
  pantryItems: readonly PantryItemView[];
  homeCookedThisMonth: number;
  hideCalories: boolean;
  initialServings?: number;
  onConfirmLog: (payload: {
    meal: MealEnum;
    servings: number;
    deductPantry: boolean;
    rating: number | null;
  }) => Promise<void>;
}

const MEAL_OPTIONS: { id: MealEnum; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];

function inferDefaultMeal(tags: string[]): MealEnum {
  for (const tag of tags) {
    const t = tag.toLowerCase();
    if (t === 'breakfast' || t === 'lunch' || t === 'dinner' || t === 'snack') {
      return t;
    }
  }
  const hour = new Date().getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour < 19) return 'snack';
  return 'dinner';
}

export function FinishCookingSheet({
  open,
  onOpenChange,
  recipe,
  pantryItems,
  homeCookedThisMonth,
  hideCalories,
  initialServings = 1,
  onConfirmLog,
}: FinishCookingSheetProps) {
  const [servings, setServings] = useState<number>(initialServings);
  const [meal, setMeal] = useState<MealEnum>(() => inferDefaultMeal(recipe.tags));
  const [deductPantry, setDeductPantry] = useState<boolean>(true);
  const [rating, setRating] = useState<number>(5);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deductions = useMemo(
    () =>
      computePantryDeductions({
        ingredients: recipe.ingredients,
        recipeServings: recipe.servings,
        cookedServings: servings,
        pantryItems,
      }),
    [recipe.ingredients, recipe.servings, servings, pantryItems],
  );

  if (!open) return null;

  const totalKcal = Math.round(recipe.kcal_per_serving * servings);
  const totalP = round1(recipe.protein_per_serving * servings);
  const totalC = round1(recipe.carbs_per_serving * servings);
  const totalF = round1(recipe.fat_per_serving * servings);

  async function handleLog() {
    setError(null);
    setSubmitting(true);
    try {
      await onConfirmLog({
        meal,
        servings,
        deductPantry: deductPantry && deductions.length > 0,
        rating,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log meal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Enjoy your meal"
      onClose={() => onOpenChange(false)}
    >
      <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom">
        <div className="flex items-center justify-between">
          <div className="w-10" />
          <h2 className="text-lg font-bold text-foreground">Enjoy your meal</h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 rounded-full bg-primary-soft px-3.5 py-2 text-xs font-semibold text-brand-text">
          <Sparkles className="h-4 w-4" />
          <span>
            Home-cooked meal #{homeCookedThisMonth + 1} this month
          </span>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {error}
          </div>
        ) : null}

        <div className="rounded-[18px] border border-border/70 bg-background p-3.5 space-y-2">
          <h3 className="text-sm font-bold text-foreground">{recipe.title}</h3>
          {!hideCalories ? (
            <p className="text-xs text-muted-foreground">
              {Math.round(recipe.kcal_per_serving)} kcal per serving ·{' '}
              <span className="font-semibold text-foreground">{totalKcal} kcal total</span>
            </p>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-macro-protein/15 px-2.5 py-0.5 text-[11px] font-semibold text-macro-protein">
              {totalP}g P
            </span>
            <span className="rounded-full bg-macro-carbs/15 px-2.5 py-0.5 text-[11px] font-semibold text-macro-carbs">
              {totalC}g C
            </span>
            <span className="rounded-full bg-macro-fat/15 px-2.5 py-0.5 text-[11px] font-semibold text-macro-fat">
              {totalF}g F
            </span>
            <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-text">
              Home-cooked
            </span>
          </div>
        </div>

        {/* Servings stepper */}
        <div className="flex items-center justify-between py-1">
          <span className="text-sm font-bold text-foreground">I ate</span>
          <div className="flex items-center gap-2 rounded-full border border-border bg-background p-1">
            <button
              type="button"
              aria-label="Decrease serving"
              onClick={() => setServings((s) => Math.max(0.5, round1(s - 0.5)))}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-xs active:scale-95"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[84px] text-center text-sm font-semibold text-foreground">
              {servings} {servings === 1 ? 'serving' : 'servings'}
            </span>
            <button
              type="button"
              aria-label="Increase serving"
              onClick={() => setServings((s) => Math.min(8, round1(s + 0.5)))}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald text-[#043927] shadow-xs active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Meal slot chips */}
        <div className="grid grid-cols-4 gap-2">
          {MEAL_OPTIONS.map((opt) => {
            const active = meal === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMeal(opt.id)}
                className={cn(
                  'min-h-[42px] rounded-full text-xs font-semibold transition-all active:scale-95',
                  active
                    ? 'bg-emerald text-[#043927]'
                    : 'border border-border bg-background text-muted-foreground hover:bg-muted',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Pantry Deduction Confirmation */}
        {deductions.length > 0 ? (
          <div className="rounded-[18px] border border-border/70 bg-background p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-foreground">
                Deduct used ingredients from pantry
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={deductPantry}
                onClick={() => setDeductPantry((prev) => !prev)}
                className={cn(
                  'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
                  deductPantry ? 'bg-emerald' : 'bg-muted',
                )}
              >
                <span
                  className={cn(
                    'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                    deductPantry ? 'translate-x-6' : 'translate-x-1',
                  )}
                />
              </button>
            </div>

            {deductPantry ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border/60 pt-2">
                {deductions.map((d) => (
                  <div
                    key={d.pantryItemId}
                    className="flex items-center justify-between text-[11px] text-muted-foreground"
                  >
                    <span className="truncate">{d.pantryName}</span>
                    <span className="shrink-0 font-semibold text-foreground">
                      −{Math.round(d.deductGrams)} g
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Star rating */}
        <div className="flex items-center justify-between py-1">
          <span className="text-sm font-bold text-foreground">How was it?</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                onClick={() => setRating(star)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-muted active:scale-90"
              >
                <Star
                  className={cn(
                    'h-6 w-6',
                    star <= rating
                      ? 'fill-macro-carbs text-macro-carbs'
                      : 'text-muted-foreground/40',
                  )}
                />
              </button>
            ))}
          </div>
        </div>

        <Button
          type="button"
          disabled={submitting}
          onClick={() => void handleLog()}
          className="h-12 w-full rounded-full text-sm font-bold fab-shadow"
        >
          <Check className="h-4 w-4" />
          {submitting
            ? 'Logging meal...'
            : hideCalories
              ? 'Log home-cooked meal'
              : `Log meal (${totalKcal} kcal)`}
        </Button>
      </div>
    </BottomSheetBackdrop>
  );
}
