'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  getOwnedFoodDetailsClient,
  submitFoodForApprovalClient,
  updateOwnedFoodClient,
  type OwnedFoodDetails,
} from '@/features/food/client-queries';
import {
  SERVING_UNITS,
  updateOwnedFoodSchema,
  type ServingUnitOption,
} from '@/features/food/schemas';
import {
  computeMacrosForGrams,
  computePer100gFromServing,
  GENERIC_UNIT_GRAMS,
  round1,
} from '@/lib/nutrition';

interface AiFoodReviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  foodId: string | null;
  initialDetails?: OwnedFoodDetails | null;
  onUpdated?: (details: OwnedFoodDetails) => void;
}

const DEFAULT_GRAMS_BY_UNIT: Record<ServingUnitOption, number> = {
  g: 1,
  ml: 1,
  piece: 50,
  slice: 30,
  bowl: GENERIC_UNIT_GRAMS.bowl ?? 250,
  cup: GENERIC_UNIT_GRAMS.cup ?? 240,
  tbsp: GENERIC_UNIT_GRAMS.tbsp ?? 15,
  tsp: GENERIC_UNIT_GRAMS.tsp ?? 5,
  serving: 100,
};

function isServingUnitOption(val: string): val is ServingUnitOption {
  return (SERVING_UNITS as readonly string[]).includes(val);
}

function getInitialFormState(details: OwnedFoodDetails) {
  const { food, units, aliases, submittedForApproval } = details;
  const matchedUnit = units.find((u) => isServingUnitOption(u.unit));

  let servingUnit: ServingUnitOption = food.is_liquid ? 'ml' : 'g';
  let servingAmount = 100;
  let gramsPerUnit = 1;

  if (matchedUnit && isServingUnitOption(matchedUnit.unit)) {
    servingUnit = matchedUnit.unit;
    servingAmount = 1;
    gramsPerUnit = Number(matchedUnit.grams) || 100;
  } else if (Number(food.default_serving_g) !== 100) {
    servingUnit = 'serving';
    servingAmount = 1;
    gramsPerUnit = Number(food.default_serving_g) || 100;
  }

  const totalGrams =
    servingUnit === 'g' || servingUnit === 'ml'
      ? servingAmount
      : servingAmount * gramsPerUnit;
  const macros = computeMacrosForGrams(
    {
      kcal_100: Number(food.kcal_100),
      protein_100: Number(food.protein_100),
      carbs_100: Number(food.carbs_100),
      fat_100: Number(food.fat_100),
      fiber_100: Number(food.fiber_100),
    },
    totalGrams,
  );

  return {
    name: food.name,
    brand: food.brand ?? '',
    cuisine: food.cuisine ?? '',
    servingAmount: String(servingAmount),
    servingUnit,
    gramsPerUnit: String(round1(gramsPerUnit)),
    kcal: String(macros.kcal),
    proteinG: String(macros.protein_g),
    carbsG: String(macros.carbs_g),
    fatG: String(macros.fat_g),
    fiberG: String(macros.fiber_g),
    aliasesRaw: aliases.map((a) => a.alias).join(', '),
    submittedForApproval,
  };
}

export function AiFoodReviewSheet(props: AiFoodReviewSheetProps) {
  if (!props.open || !props.foodId) return null;
  return <AiFoodReviewSheetLoader {...props} foodId={props.foodId} />;
}

function AiFoodReviewSheetLoader({
  onOpenChange,
  userId,
  foodId,
  initialDetails,
  onUpdated,
}: AiFoodReviewSheetProps & { foodId: string }) {
  const detailQuery = useQuery({
    queryKey: ['foods', 'owned-detail', userId, foodId],
    queryFn: () => getOwnedFoodDetailsClient(userId, foodId),
    initialData: initialDetails ?? undefined,
    staleTime: 0,
  });

  if (detailQuery.data) {
    return (
      <AiFoodReviewForm
        key={`${detailQuery.data.food.id}-${detailQuery.data.submittedForApproval}`}
        details={detailQuery.data}
        userId={userId}
        onOpenChange={onOpenChange}
        onUpdated={onUpdated}
      />
    );
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Review food details"
      onClose={() => onOpenChange(false)}
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border-t border-border bg-background shadow-2xl">
        <div className="shrink-0 flex flex-col items-center border-b border-border/60 px-4 pt-2.5 pb-2.5">
          <div className="mb-2 h-1 w-10 rounded-full bg-border" />
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                Review food details
              </h2>
              <p className="text-xs text-muted-foreground">
                Edit values in My foods or submit to database
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close review food details"
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="px-4 py-4 space-y-3">
          {detailQuery.error ? (
            <Card className="p-5 text-center space-y-2">
              <AlertCircle className="mx-auto h-6 w-6 text-destructive" />
              <p className="text-sm font-semibold text-foreground">
                Could not load food details
              </p>
              <p className="text-xs text-muted-foreground">
                {detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : 'Please try again.'}
              </p>
            </Card>
          ) : (
            <>
              <Skeleton className="h-14 w-full rounded-[16px]" />
              <Skeleton className="h-36 w-full rounded-[16px]" />
              <Skeleton className="h-36 w-full rounded-[16px]" />
            </>
          )}
        </div>
      </div>
    </BottomSheetBackdrop>
  );
}

function AiFoodReviewForm({
  details,
  userId,
  onOpenChange,
  onUpdated,
}: {
  details: OwnedFoodDetails;
  userId: string;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (details: OwnedFoodDetails) => void;
}) {
  const queryClient = useQueryClient();
  const initial = useMemo(() => getInitialFormState(details), [details]);

  const [name, setName] = useState(initial.name);
  const [brand, setBrand] = useState(initial.brand);
  const [cuisine, setCuisine] = useState(initial.cuisine);
  const [servingAmount, setServingAmount] = useState(initial.servingAmount);
  const [servingUnit, setServingUnit] = useState<ServingUnitOption>(initial.servingUnit);
  const [gramsPerUnit, setGramsPerUnit] = useState(initial.gramsPerUnit);
  const [kcal, setKcal] = useState(initial.kcal);
  const [proteinG, setProteinG] = useState(initial.proteinG);
  const [carbsG, setCarbsG] = useState(initial.carbsG);
  const [fatG, setFatG] = useState(initial.fatG);
  const [fiberG, setFiberG] = useState(initial.fiberG);
  const [aliasesRaw, setAliasesRaw] = useState(initial.aliasesRaw);
  const [submittedForApproval, setSubmittedForApproval] = useState(
    initial.submittedForApproval,
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const foodId = details.food.id;
  const isWeightOrVolume = servingUnit === 'g' || servingUnit === 'ml';

  function handleUnitChange(nextUnit: ServingUnitOption) {
    setServingUnit(nextUnit);
    if (nextUnit === 'g' || nextUnit === 'ml') {
      setGramsPerUnit('1');
      if (servingAmount === '1') {
        setServingAmount('100');
      }
    } else {
      const existingUnit = details.units.find((u) => u.unit === nextUnit);
      setGramsPerUnit(
        String(
          existingUnit
            ? Number(existingUnit.grams)
            : (DEFAULT_GRAMS_BY_UNIT[nextUnit] ?? 100),
        ),
      );
      if (servingAmount === '100') {
        setServingAmount('1');
      }
    }
  }

  const per100Preview = useMemo(() => {
    const amountNum = Number.parseFloat(servingAmount);
    const unitGramsNum = Number.parseFloat(gramsPerUnit);
    const totalGrams = isWeightOrVolume
      ? amountNum
      : amountNum * (Number.isFinite(unitGramsNum) ? unitGramsNum : 0);

    if (!Number.isFinite(totalGrams) || totalGrams <= 0) {
      return { kcal_100: 0, protein_100: 0, carbs_100: 0, fat_100: 0, fiber_100: 0 };
    }

    return computePer100gFromServing({
      servingGrams: totalGrams,
      kcal: Math.max(0, Number.parseFloat(kcal) || 0),
      proteinG: Math.max(0, Number.parseFloat(proteinG) || 0),
      carbsG: Math.max(0, Number.parseFloat(carbsG) || 0),
      fatG: Math.max(0, Number.parseFloat(fatG) || 0),
      fiberG: Math.max(0, Number.parseFloat(fiberG) || 0),
    });
  }, [
    carbsG,
    fatG,
    fiberG,
    gramsPerUnit,
    isWeightOrVolume,
    kcal,
    proteinG,
    servingAmount,
  ]);

  function validateForm() {
    setFieldErrors({});
    setFormError(null);

    const candidate = {
      name,
      brand,
      cuisine,
      servingAmount: Number.parseFloat(servingAmount),
      servingUnit,
      gramsPerUnit: isWeightOrVolume ? 1 : Number.parseFloat(gramsPerUnit),
      kcal: Number.parseFloat(kcal),
      proteinG: Number.parseFloat(proteinG || '0'),
      carbsG: Number.parseFloat(carbsG || '0'),
      fatG: Number.parseFloat(fatG || '0'),
      fiberG: Number.parseFloat(fiberG || '0'),
      aliasesRaw,
    };

    const parsed = updateOwnedFoodSchema.safeParse(candidate);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        brand: flat.brand?.[0],
        cuisine: flat.cuisine?.[0],
        servingAmount: flat.servingAmount?.[0],
        gramsPerUnit: flat.gramsPerUnit?.[0],
        kcal: flat.kcal?.[0],
        proteinG: flat.proteinG?.[0],
        carbsG: flat.carbsG?.[0],
        fatG: flat.fatG?.[0],
        fiberG: flat.fiberG?.[0],
      });
      return null;
    }
    return parsed.data;
  }

  async function saveChanges(): Promise<OwnedFoodDetails | null> {
    const validated = validateForm();
    if (!validated) return null;

    const updated = await updateOwnedFoodClient(userId, foodId, validated);
    queryClient.setQueryData(['foods', 'owned-detail', userId, foodId], updated);
    void queryClient.invalidateQueries({ queryKey: ['foods', 'my', userId] });
    onUpdated?.(updated);
    return updated;
  }

  async function handleSaveOnly() {
    if (saving || submitting) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const updated = await saveChanges();
      if (updated) {
        setStatusMessage('Changes saved to My foods.');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save food details.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitForApproval() {
    if (saving || submitting || submittedForApproval) return;
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const updated = await saveChanges();
      if (!updated) {
        setSubmitting(false);
        return;
      }
      await submitFoodForApprovalClient(userId, foodId);
      const nextDetails: OwnedFoodDetails = {
        ...updated,
        submittedForApproval: true,
      };
      setSubmittedForApproval(true);
      queryClient.setQueryData(['foods', 'owned-detail', userId, foodId], nextDetails);
      onUpdated?.(nextDetails);
      setStatusMessage(
        'Submitted for approval! It will be added to the shared database once reviewed.',
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not submit food for approval.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Review food details"
      onClose={() => onOpenChange(false)}
    >
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border-t border-border bg-background shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex flex-col items-center border-b border-border/60 px-4 pt-2.5 pb-2.5">
          <div className="mb-2 h-1 w-10 rounded-full bg-border" />
          <div className="flex w-full items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                Review food details
              </h2>
              <p className="text-xs text-muted-foreground">
                Edit values in My foods or submit to database
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close review food details"
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 py-3 space-y-3">
          {/* Visibility & Approval Banner */}
          {submittedForApproval ? (
            <div className="flex items-start gap-2.5 rounded-[14px] border border-emerald/40 bg-primary-soft px-3.5 py-2.5 text-xs text-brand-text">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Submitted for database approval</p>
                <p className="opacity-90">
                  Currently saved privately in My foods; it will join the shared database
                  once approved.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-[14px] border border-macro-carbs/40 bg-macro-carbs/10 px-3.5 py-2.5 text-xs text-foreground">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <div>
                <p className="font-semibold">Saved privately in My foods</p>
                <p className="text-muted-foreground">
                  Adjust any details below, then submit for approval when ready to share
                  with the food database.
                </p>
              </div>
            </div>
          )}

          {/* Identity */}
          <Card className="p-4 space-y-3">
            <div>
              <label
                htmlFor="ai-food-name"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Food name
              </label>
              <Input
                id="ai-food-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sattu paratha"
              />
              {fieldErrors.name ? (
                <p className="mt-1 text-xs text-destructive">{fieldErrors.name}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ai-food-brand"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Brand (optional)
                </label>
                <Input
                  id="ai-food-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Homemade"
                />
              </div>
              <div>
                <label
                  htmlFor="ai-food-cuisine"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Cuisine / category
                </label>
                <Input
                  id="ai-food-cuisine"
                  value={cuisine}
                  onChange={(e) => setCuisine(e.target.value)}
                  placeholder="Indian"
                />
              </div>
            </div>
          </Card>

          {/* Serving */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Serving size</h3>
              <Badge variant="outline">
                {Math.round(per100Preview.kcal_100)} kcal /{' '}
                {servingUnit === 'ml' ? '100 ml' : '100 g'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ai-serving-amount"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Amount
                </label>
                <Input
                  id="ai-serving-amount"
                  type="number"
                  step="any"
                  min="0.1"
                  value={servingAmount}
                  onChange={(e) => setServingAmount(e.target.value)}
                />
                {fieldErrors.servingAmount ? (
                  <p className="mt-1 text-xs text-destructive">
                    {fieldErrors.servingAmount}
                  </p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="ai-serving-unit"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Unit
                </label>
                <select
                  id="ai-serving-unit"
                  value={servingUnit}
                  onChange={(e) => handleUnitChange(e.target.value as ServingUnitOption)}
                  className="h-12 w-full rounded-[14px] border border-input bg-card px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  {SERVING_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!isWeightOrVolume ? (
              <div>
                <label
                  htmlFor="ai-grams-per-unit"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Weight of 1 {servingUnit} (grams)
                </label>
                <Input
                  id="ai-grams-per-unit"
                  type="number"
                  step="any"
                  min="1"
                  value={gramsPerUnit}
                  onChange={(e) => setGramsPerUnit(e.target.value)}
                />
                {fieldErrors.gramsPerUnit ? (
                  <p className="mt-1 text-xs text-destructive">
                    {fieldErrors.gramsPerUnit}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Card>

          {/* Nutrition for Serving */}
          <Card className="p-4 space-y-3">
            <h3 className="text-sm font-bold text-foreground">
              Nutrition per {servingAmount || '1'} {servingUnit}
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ai-kcal"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Calories (kcal)
                </label>
                <Input
                  id="ai-kcal"
                  type="number"
                  step="any"
                  min="0"
                  value={kcal}
                  onChange={(e) => setKcal(e.target.value)}
                />
                {fieldErrors.kcal ? (
                  <p className="mt-1 text-xs text-destructive">{fieldErrors.kcal}</p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="ai-protein"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Protein (g)
                </label>
                <Input
                  id="ai-protein"
                  type="number"
                  step="any"
                  min="0"
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="ai-carbs"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Carbs (g)
                </label>
                <Input
                  id="ai-carbs"
                  type="number"
                  step="any"
                  min="0"
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="ai-fat"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Fat (g)
                </label>
                <Input
                  id="ai-fat"
                  type="number"
                  step="any"
                  min="0"
                  value={fatG}
                  onChange={(e) => setFatG(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="ai-fiber"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Fiber (g)
                </label>
                <Input
                  id="ai-fiber"
                  type="number"
                  step="any"
                  min="0"
                  value={fiberG}
                  onChange={(e) => setFiberG(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-aliases"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Search aliases (comma-separated)
              </label>
              <Input
                id="ai-aliases"
                value={aliasesRaw}
                onChange={(e) => setAliasesRaw(e.target.value)}
                placeholder="e.g. sattu parantha, stuffed paratha"
              />
            </div>
          </Card>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-border/60 bg-card px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-2.5">
          {formError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {formError}
            </p>
          ) : null}
          {statusMessage ? (
            <p role="status" className="text-xs font-semibold text-brand-text">
              {statusMessage}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving || submitting}
              onClick={() => void handleSaveOnly()}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Save changes
                </>
              )}
            </Button>

            <Button
              type="button"
              disabled={saving || submitting || submittedForApproval}
              onClick={() => void handleSubmitForApproval()}
              className="fab-shadow"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : submittedForApproval ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Submitted
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Submit for approval
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </BottomSheetBackdrop>
  );
}
