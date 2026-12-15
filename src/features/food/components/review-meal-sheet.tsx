'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BadgeCheck,
  ChefHat,
  Info,
  Loader2,
  Minus,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { recordRecentFood, type OwnedFoodDetails } from '@/features/food/client-queries';
import { AiFoodReviewSheet } from '@/features/food/components/ai-food-review-sheet';
import {
  applyOptimisticDiaryItems,
  saveDiarySnapshot,
  saveMealLogWithOffline,
} from '@/features/food/log-queries';
import type { DiaryDayData, DiaryItemView } from '@/features/food/log-types';
import { AI_LOW_CONFIDENCE_THRESHOLD } from '@/lib/ai/constants';
import { sumResolvedTotals } from '@/lib/food-engine/resolver';
import type {
  AiResolutionStatus,
  ResolvedAlternative,
  ResolvedItem,
} from '@/lib/food-engine/types';
import { resolveGramsForUnit } from '@/lib/food-engine/units';
import { computeMacrosForGrams, round1 } from '@/lib/nutrition';
import { upsertOfflineCachedFood } from '@/lib/offline/queue';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { MealEnum } from '@/types';

const MEAL_LABELS: { id: MealEnum; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];

interface ReviewMealSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  logDate: string;
  initialMeal: MealEnum;
  initialItems: ResolvedItem[];
  existingMealLogIds?: Partial<Record<MealEnum, string | null>>;
  initialIsHomeCooked?: boolean;
  hideCalories: boolean;
  aiStatus?: AiResolutionStatus;
  aiMessage?: string | null;
  onSaved?: (meal: MealEnum, queued: boolean) => void;
}

interface EditableItem extends ResolvedItem {
  localKey: string;
  editingGramsPerUnit?: boolean;
}

function recalculateItemForQuantityAndUnit(
  item: EditableItem,
  nextQuantity: number,
  nextUnit: string,
  nextGramsPerUnit: number,
): EditableItem {
  const safeQty = Math.max(0.1, round1(nextQuantity));
  const safeGramsPerUnit = Math.max(0.5, round1(nextGramsPerUnit));
  const totalGrams = round1(safeQty * safeGramsPerUnit);

  if (item.unmatched) {
    // Scale manually entered macros proportionally when quantity changes
    const prevQty = item.quantity > 0 ? item.quantity : 1;
    const ratio = safeQty / prevQty;
    return {
      ...item,
      quantity: safeQty,
      unit: nextUnit,
      grams_per_unit: safeGramsPerUnit,
      grams: totalGrams,
      kcal: round1(item.kcal * ratio),
      protein_g: round1(item.protein_g * ratio),
      carbs_g: round1(item.carbs_g * ratio),
      fat_g: round1(item.fat_g * ratio),
      fiber_g: round1(item.fiber_g * ratio),
    };
  }

  const macros = computeMacrosForGrams(
    {
      kcal_100: item.kcal_100,
      protein_100: item.protein_100,
      carbs_100: item.carbs_100,
      fat_100: item.fat_100,
      fiber_100: item.fiber_100,
    },
    totalGrams,
  );

  return {
    ...item,
    quantity: safeQty,
    unit: nextUnit,
    grams_per_unit: safeGramsPerUnit,
    grams: macros.grams,
    kcal: macros.kcal,
    protein_g: macros.protein_g,
    carbs_g: macros.carbs_g,
    fat_g: macros.fat_g,
    fiber_g: macros.fiber_g,
  };
}

export function ReviewMealSheet(props: ReviewMealSheetProps) {
  if (!props.open) return null;
  return <ReviewMealSheetContent {...props} />;
}

function ReviewMealSheetContent({
  onOpenChange,
  userId,
  logDate,
  initialMeal,
  initialItems,
  existingMealLogIds,
  initialIsHomeCooked = true,
  hideCalories,
  aiStatus,
  aiMessage,
  onSaved,
}: ReviewMealSheetProps) {
  const queryClient = useQueryClient();
  const [meal, setMeal] = useState<MealEnum>(initialMeal);
  const [isHomeCooked, setIsHomeCooked] = useState<boolean>(initialIsHomeCooked);
  const [items, setItems] = useState<EditableItem[]>(() =>
    initialItems.map((item, idx) => ({
      ...item,
      localKey: `${item.food_id ?? 'manual'}-${idx}`,
      editingGramsPerUnit: false,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewingFood, setReviewingFood] = useState<{
    localKey: string;
    foodId: string;
  } | null>(null);

  const totals = useMemo(() => sumResolvedTotals(items), [items]);
  const totalMacroG = Math.max(1, totals.protein_g + totals.carbs_g + totals.fat_g);

  function updateItem(localKey: string, updater: (cur: EditableItem) => EditableItem) {
    setItems((prev) =>
      prev.map((item) => (item.localKey === localKey ? updater(item) : item)),
    );
  }

  function removeItem(localKey: string) {
    setItems((prev) => prev.filter((item) => item.localKey !== localKey));
  }

  function handleFoodDetailsUpdated(localKey: string, details: OwnedFoodDetails) {
    updateItem(localKey, (cur) => {
      const foodUnits = details.units.map((u) => ({
        unit: u.unit,
        grams: Number(u.grams),
      }));
      const unitInfo = resolveGramsForUnit({
        quantity: cur.quantity,
        unit: cur.unit,
        foodUnits,
        defaultServingG: Number(details.food.default_serving_g),
        isLiquid: details.food.is_liquid,
        explicitUnit: true,
        phraseLabel: details.food.name,
      });

      const updatedBase: EditableItem = {
        ...cur,
        name: details.food.name,
        kcal_100: Number(details.food.kcal_100),
        protein_100: Number(details.food.protein_100),
        carbs_100: Number(details.food.carbs_100),
        fat_100: Number(details.food.fat_100),
        fiber_100: Number(details.food.fiber_100),
        available_units: unitInfo.availableUnits,
        unit_assumed: unitInfo.assumed,
        low_confidence: false,
        needs_confirmation: false,
        assumptions: details.submittedForApproval
          ? ['Submitted for database approval (saved in My foods)']
          : ['Edited in My foods'],
      };

      return recalculateItemForQuantityAndUnit(
        updatedBase,
        cur.quantity,
        unitInfo.unit,
        unitInfo.gramsPerUnit,
      );
    });
  }

  function handleSwapCandidate(localKey: string, alt: ResolvedAlternative) {
    updateItem(localKey, (cur) => {
      const matchingUnit = alt.available_units.find((u) => u.unit === cur.unit) ??
        alt.available_units[0] ?? {
          unit: cur.unit,
          grams: alt.default_serving_g || 100,
        };

      const swappedBase: EditableItem = {
        ...cur,
        food_id: alt.food_id,
        name: alt.name,
        kcal_100: alt.kcal_100,
        protein_100: alt.protein_100,
        carbs_100: alt.carbs_100,
        fat_100: alt.fat_100,
        fiber_100: alt.fiber_100,
        source: 'db',
        match_confidence: 1,
        needs_confirmation: false,
        unmatched: false,
        available_units: alt.available_units,
        alternatives: [],
        assumptions:
          matchingUnit.unit !== 'g' && matchingUnit.unit !== 'ml'
            ? [`1 ${matchingUnit.unit} = ${Math.round(matchingUnit.grams)} g`]
            : [],
      };

      return recalculateItemForQuantityAndUnit(
        swappedBase,
        cur.quantity,
        matchingUnit.unit,
        matchingUnit.grams,
      );
    });
  }

  async function handleSave() {
    if (items.length === 0 || saving) return;
    setError(null);
    setSaving(true);

    const mealLogId = existingMealLogIds?.[meal] ?? generateUuid();
    const preparedItems = items.map((item) => ({
      id: generateUuid(),
      food_id: item.food_id,
      name: item.name.trim() || 'Food item',
      quantity: item.quantity,
      unit: item.unit,
      grams: item.grams,
      kcal: round1(Math.max(0, item.kcal)),
      protein_g: round1(Math.max(0, item.protein_g)),
      carbs_g: round1(Math.max(0, item.carbs_g)),
      fat_g: round1(Math.max(0, item.fat_g)),
      fiber_g: round1(Math.max(0, item.fiber_g)),
      source: item.source,
      match_confidence: item.food_id ? item.match_confidence : null,
    }));

    const optimisticDiaryItems: DiaryItemView[] = preparedItems.map((it) => ({
      ...it,
      meal_log_id: mealLogId,
    }));

    const queryKey = ['diary', userId, logDate];
    const previousDiary = queryClient.getQueryData<DiaryDayData>(queryKey);
    const optimisticDiary = applyOptimisticDiaryItems(
      previousDiary,
      logDate,
      meal,
      mealLogId,
      isHomeCooked,
      optimisticDiaryItems,
    );
    queryClient.setQueryData(queryKey, optimisticDiary);
    saveDiarySnapshot(userId, logDate, optimisticDiary);

    try {
      const { queued } = await saveMealLogWithOffline(userId, {
        mealLogId,
        logDate,
        meal,
        isHomeCooked,
        items: preparedItems,
      });

      // Keep local recents cache warm for offline reuse
      for (const item of items) {
        if (item.food_id) {
          const summary = {
            id: item.food_id,
            name: item.name,
            brand: null,
            cuisine: null,
            kcal_100: item.kcal_100,
            protein_100: item.protein_100,
            carbs_100: item.carbs_100,
            fat_100: item.fat_100,
            fiber_100: item.fiber_100,
            is_liquid: item.unit === 'ml' || item.unit === 'l',
            default_serving_g: item.grams_per_unit,
            default_serving_label: `1 ${item.unit} (${Math.round(item.grams_per_unit)} g)`,
            source: item.source === 'ai' ? ('ai' as const) : ('seed' as const),
            verified: item.food_verified ?? item.source === 'db',
          };
          recordRecentFood(userId, summary);
          upsertOfflineCachedFood(userId, 'recent', {
            ...summary,
            units: item.available_units
              .filter((u) => u.unit !== 'g' && u.unit !== 'ml')
              .map((u) => ({ unit: u.unit, grams: u.grams })),
          });
        }
      }

      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
      onOpenChange(false);
      onSaved?.(meal, queued);
    } catch (err) {
      if (previousDiary) {
        queryClient.setQueryData(queryKey, previousDiary);
        saveDiarySnapshot(userId, logDate, previousDiary);
      }
      setError(
        err instanceof Error ? err.message : 'Could not save meal. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop ariaLabel="Review your meal" onClose={() => onOpenChange(false)}>
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border-t border-border bg-background shadow-2xl">
        {/* Sheet Handle & Header */}
        <div className="shrink-0 flex flex-col items-center pt-2.5 pb-2 px-4 border-b border-border/60">
          <div className="h-1 w-10 rounded-full bg-border mb-2" />
          <div className="flex w-full items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Review your meal
            </h2>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close review sheet"
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Items List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 py-3 space-y-3">
          {aiStatus && aiStatus !== 'ok' ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[14px] border border-macro-carbs/40 bg-macro-carbs/10 px-3.5 py-2.5 text-xs text-foreground"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {aiStatus === 'quota'
                    ? 'Daily AI limit reached'
                    : 'AI unavailable right now'}
                </p>
                <p className="text-muted-foreground">
                  {aiMessage ??
                    'Database matches still work, and you can enter missing items manually or search the DB.'}
                </p>
              </div>
            </div>
          ) : null}

          {items.length === 0 ? (
            <Card className="p-6 text-center">
              <p className="text-sm font-medium text-muted-foreground">
                No items left in this draft.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => onOpenChange(false)}
              >
                Back to search
              </Button>
            </Card>
          ) : (
            items.map((item) => {
              const stepDelta = item.unit === 'g' || item.unit === 'ml' ? 25 : 0.5;
              const unitOptions =
                item.available_units.length > 0
                  ? item.available_units
                  : [{ unit: item.unit, grams: item.grams_per_unit }];

              return (
                <Card key={item.localKey} className="space-y-3 p-4">
                  {/* Top row: Name, Badge, Kcal & Remove */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-[15px] font-bold text-foreground truncate">
                          {item.name}
                        </h3>
                        {item.source === 'db' ? (
                          <Badge variant="emerald" className="px-2 py-0.5 text-[10px]">
                            <BadgeCheck className="h-3 w-3" />
                            Database
                          </Badge>
                        ) : item.source === 'ai' ? (
                          <Badge variant="amber" className="px-2 py-0.5 text-[10px]">
                            <Sparkles className="h-3 w-3" />
                            AI estimate
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="px-2 py-0.5 text-[10px]">
                            <AlertTriangle className="h-3 w-3" />
                            Manual entry
                          </Badge>
                        )}
                        {item.source === 'ai' &&
                        (item.low_confidence ||
                          item.match_confidence < AI_LOW_CONFIDENCE_THRESHOLD) ? (
                          <Badge variant="coral" className="px-2 py-0.5 text-[10px]">
                            Rough estimate, please check
                          </Badge>
                        ) : null}
                        {item.food_id &&
                        (item.source === 'ai' || item.food_verified === false) ? (
                          <button
                            type="button"
                            onClick={() =>
                              setReviewingFood({
                                localKey: item.localKey,
                                foodId: item.food_id as string,
                              })
                            }
                            aria-label={`Review and edit ${item.name}`}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground hover:border-emerald/60 hover:bg-primary-soft active:scale-95 transition-all"
                          >
                            <SlidersHorizontal className="h-3 w-3 text-brand-text" />
                            Review
                          </button>
                        ) : null}
                      </div>
                      {item.needs_confirmation &&
                      !item.unmatched &&
                      item.alternatives.length > 0 ? (
                        <p className="mt-0.5 text-[11px] font-medium text-warning">
                          Check match — pick an option below if needed
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-start gap-2 shrink-0">
                      <div className="text-right">
                        {!hideCalories ? (
                          <p className="text-[15px] font-bold text-foreground">
                            {Math.round(item.kcal)} kcal
                          </p>
                        ) : null}
                        <p className="text-[11px] font-medium text-muted-foreground">
                          <span className="text-macro-protein">
                            P {Math.round(item.protein_g)}g
                          </span>{' '}
                          ·{' '}
                          <span className="text-macro-carbs">
                            C {Math.round(item.carbs_g)}g
                          </span>{' '}
                          ·{' '}
                          <span className="text-macro-fat">
                            F {Math.round(item.fat_g)}g
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.localKey)}
                        aria-label={`Remove ${item.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Stepper & Unit Selector */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="flex items-center gap-1 rounded-full bg-muted/60 p-1">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.name}`}
                        onClick={() =>
                          updateItem(item.localKey, (cur) =>
                            recalculateItemForQuantityAndUnit(
                              cur,
                              Math.max(
                                cur.unit === 'g' || cur.unit === 'ml' ? 10 : 0.5,
                                round1(cur.quantity - stepDelta),
                              ),
                              cur.unit,
                              cur.grams_per_unit,
                            ),
                          )
                        }
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-xs hover:bg-muted active:scale-95"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        aria-label={`Quantity for ${item.name}`}
                        value={item.quantity}
                        onChange={(e) => {
                          const parsed = Number.parseFloat(e.target.value);
                          if (Number.isFinite(parsed) && parsed > 0) {
                            updateItem(item.localKey, (cur) =>
                              recalculateItemForQuantityAndUnit(
                                cur,
                                parsed,
                                cur.unit,
                                cur.grams_per_unit,
                              ),
                            );
                          }
                        }}
                        className="w-14 bg-transparent text-center text-sm font-bold text-foreground focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.name}`}
                        onClick={() =>
                          updateItem(item.localKey, (cur) =>
                            recalculateItemForQuantityAndUnit(
                              cur,
                              round1(cur.quantity + stepDelta),
                              cur.unit,
                              cur.grams_per_unit,
                            ),
                          )
                        }
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-card text-foreground shadow-xs hover:bg-muted active:scale-95"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <select
                      aria-label={`Unit for ${item.name}`}
                      value={item.unit}
                      onChange={(e) => {
                        const nextUnit = e.target.value;
                        const found = unitOptions.find((u) => u.unit === nextUnit);
                        const nextGramsPerUnit = found?.grams ?? item.grams_per_unit;
                        const nextQty =
                          (nextUnit === 'g' || nextUnit === 'ml') &&
                          item.unit !== 'g' &&
                          item.unit !== 'ml'
                            ? Math.max(10, Math.round(item.grams))
                            : item.unit === 'g' || item.unit === 'ml'
                              ? 1
                              : item.quantity;

                        updateItem(item.localKey, (cur) =>
                          recalculateItemForQuantityAndUnit(
                            cur,
                            nextQty,
                            nextUnit,
                            nextGramsPerUnit,
                          ),
                        );
                      }}
                      className="min-h-[44px] rounded-full border border-border bg-card px-3.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {unitOptions.map((opt) => (
                        <option key={opt.unit} value={opt.unit}>
                          {opt.unit}
                        </option>
                      ))}
                    </select>

                    <span className="ml-auto text-xs font-medium text-muted-foreground">
                      {Math.round(item.grams)} g
                    </span>
                  </div>

                  {/* Assumption note + inline tap-to-edit grams per unit */}
                  {item.unit !== 'g' && item.unit !== 'ml' ? (
                    <div className="pt-0.5">
                      {item.editingGramsPerUnit ? (
                        <div className="flex items-center gap-2 rounded-[12px] bg-muted/60 px-3 py-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            1 {item.unit} =
                          </span>
                          <Input
                            type="number"
                            min={1}
                            max={2000}
                            value={item.grams_per_unit}
                            onChange={(e) => {
                              const g = Number.parseFloat(e.target.value);
                              if (Number.isFinite(g) && g > 0) {
                                updateItem(item.localKey, (cur) =>
                                  recalculateItemForQuantityAndUnit(
                                    cur,
                                    cur.quantity,
                                    cur.unit,
                                    g,
                                  ),
                                );
                              }
                            }}
                            aria-label={`Grams per ${item.unit} for ${item.name}`}
                            className="h-9 w-20 px-2.5 text-xs"
                          />
                          <span className="text-xs text-muted-foreground">g</span>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="ml-auto min-h-[36px] h-9 px-3 text-xs"
                            onClick={() =>
                              updateItem(item.localKey, (cur) => ({
                                ...cur,
                                editingGramsPerUnit: false,
                              }))
                            }
                          >
                            Done
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.localKey, (cur) => ({
                              ...cur,
                              editingGramsPerUnit: true,
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="h-3 w-3" />
                          {item.unit_assumed
                            ? `Assumed 1 ${item.unit} = ${Math.round(item.grams_per_unit)} g, tap to edit`
                            : `1 ${item.unit} = ${Math.round(item.grams_per_unit)} g · tap to edit`}
                        </button>
                      )}
                    </div>
                  ) : null}

                  {/* Additional assumption / sanity notes */}
                  {(() => {
                    const extraNotes = item.assumptions.filter(
                      (note) =>
                        !note.startsWith('Assumed 1 ') &&
                        !note.startsWith('1 ') &&
                        note !== 'Rough estimate, please check',
                    );
                    if (extraNotes.length === 0 || item.unmatched) return null;
                    return (
                      <div className="space-y-0.5">
                        {extraNotes.map((note) => (
                          <p key={note} className="text-[11px] text-muted-foreground">
                            {note}
                          </p>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Unmatched Manual Nutrition Editor */}
                  {item.unmatched ? (
                    <div className="space-y-2 border-t border-border/60 pt-2.5">
                      <p className="text-xs text-muted-foreground">
                        Not in the database yet — enter nutrition manually or{' '}
                        <Link
                          href={`/food/custom?name=${encodeURIComponent(item.name)}`}
                          className="font-semibold text-brand-text underline underline-offset-2"
                        >
                          add as custom food
                        </Link>
                        .
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-muted-foreground mb-1">
                            kcal
                          </label>
                          <Input
                            type="number"
                            min={0}
                            value={item.kcal}
                            onChange={(e) => {
                              const val = Number.parseFloat(e.target.value) || 0;
                              updateItem(item.localKey, (cur) => ({
                                ...cur,
                                kcal: Math.max(0, val),
                              }));
                            }}
                            className="h-10 px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-muted-foreground mb-1">
                            Protein (g)
                          </label>
                          <Input
                            type="number"
                            min={0}
                            value={item.protein_g}
                            onChange={(e) => {
                              const val = Number.parseFloat(e.target.value) || 0;
                              updateItem(item.localKey, (cur) => ({
                                ...cur,
                                protein_g: Math.max(0, val),
                              }));
                            }}
                            className="h-10 px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-muted-foreground mb-1">
                            Carbs (g)
                          </label>
                          <Input
                            type="number"
                            min={0}
                            value={item.carbs_g}
                            onChange={(e) => {
                              const val = Number.parseFloat(e.target.value) || 0;
                              updateItem(item.localKey, (cur) => ({
                                ...cur,
                                carbs_g: Math.max(0, val),
                              }));
                            }}
                            className="h-10 px-2.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-muted-foreground mb-1">
                            Fat (g)
                          </label>
                          <Input
                            type="number"
                            min={0}
                            value={item.fat_g}
                            onChange={(e) => {
                              const val = Number.parseFloat(e.target.value) || 0;
                              updateItem(item.localKey, (cur) => ({
                                ...cur,
                                fat_g: Math.max(0, val),
                              }));
                            }}
                            className="h-10 px-2.5 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Candidate Alternatives ("Did you mean?") */}
                  {item.needs_confirmation && item.alternatives.length > 0 ? (
                    <div className="border-t border-border/60 pt-2.5">
                      <p className="text-xs font-medium text-muted-foreground mb-1.5">
                        Did you mean?
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.alternatives.map((alt) => (
                          <button
                            key={alt.food_id}
                            type="button"
                            onClick={() => handleSwapCandidate(item.localKey, alt)}
                            className="min-h-[36px] rounded-full border border-border bg-muted/40 px-3 text-xs font-medium text-foreground hover:border-emerald/60 hover:bg-primary-soft"
                          >
                            {alt.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </Card>
              );
            })
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-border/60 bg-card px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-3">
          {/* Macro Totals Summary */}
          <div className="rounded-[14px] bg-muted/60 px-3.5 py-2.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-sm font-bold text-foreground">
                {hideCalories
                  ? `${items.length} ${items.length === 1 ? 'item' : 'items'}`
                  : `Total: ${Math.round(totals.kcal)} kcal`}
              </span>
              <span className="text-muted-foreground">
                P {Math.round(totals.protein_g)}g · C {Math.round(totals.carbs_g)}g · F{' '}
                {Math.round(totals.fat_g)}g
              </span>
            </div>
            <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="bg-macro-protein transition-all"
                style={{ width: `${(totals.protein_g / totalMacroG) * 100}%` }}
              />
              <div
                className="bg-macro-carbs transition-all"
                style={{ width: `${(totals.carbs_g / totalMacroG) * 100}%` }}
              />
              <div
                className="bg-macro-fat transition-all"
                style={{ width: `${(totals.fat_g / totalMacroG) * 100}%` }}
              />
            </div>
          </div>

          {/* Meal Selector + Home-Cooked Toggle */}
          <div className="flex items-center justify-between gap-2">
            <select
              aria-label="Meal slot"
              value={meal}
              onChange={(e) => setMeal(e.target.value as MealEnum)}
              className="min-h-[44px] rounded-full border border-border bg-background px-3.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {MEAL_LABELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              role="switch"
              aria-checked={isHomeCooked}
              onClick={() => setIsHomeCooked((prev) => !prev)}
              className={cn(
                'flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                isHomeCooked
                  ? 'border-emerald/40 bg-primary-soft text-brand-text'
                  : 'border-border bg-muted/50 text-muted-foreground',
              )}
            >
              {isHomeCooked ? (
                <>
                  <ChefHat className="h-4 w-4" />
                  Home-cooked
                </>
              ) : (
                <>
                  <Store className="h-4 w-4" />
                  Eating out
                </>
              )}
            </button>
          </div>

          {error ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button
            type="button"
            disabled={items.length === 0 || saving}
            onClick={handleSave}
            className="w-full fab-shadow"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              `Save to ${MEAL_LABELS.find((m) => m.id === meal)?.label ?? meal}`
            )}
          </Button>
        </div>
      </div>

      <AiFoodReviewSheet
        open={Boolean(reviewingFood)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setReviewingFood(null);
        }}
        userId={userId}
        foodId={reviewingFood?.foodId ?? null}
        onUpdated={(details) => {
          if (reviewingFood) {
            handleFoodDetailsUpdated(reviewingFood.localKey, details);
          }
        }}
      />
    </BottomSheetBackdrop>
  );
}
