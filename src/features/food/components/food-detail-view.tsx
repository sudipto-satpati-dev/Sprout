'use client';

import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  EyeOff,
  Flame,
  Flag,
  Heart,
  Loader2,
  Minus,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  deleteCustomFoodClient,
  recordRecentFood,
  submitFoodForApprovalClient,
  submitFoodReportClient,
  toggleFavoriteFoodClient,
  type OwnedFoodDetails,
} from '@/features/food/client-queries';
import { AiFoodReviewSheet } from '@/features/food/components/ai-food-review-sheet';
import { toFoodSummary } from '@/features/food/summary';
import { ReviewMealSheet } from '@/features/food/components/review-meal-sheet';
import type { ResolvedItem } from '@/lib/food-engine/types';
import { AI_LOW_CONFIDENCE_THRESHOLD } from '@/lib/ai/constants';
import { computeMacrosForGrams, round1 } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { Food, FoodAlias, FoodUnit, GenericUnit } from '@/types';

interface ServingOption {
  key: string;
  label: string;
  gramsPerUnit: number;
  sublabel: string;
}

interface FoodDetailViewProps {
  userId: string;
  hideCalories: boolean;
  todayIso: string;
  defaultMeal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  food: Food;
  units: FoodUnit[];
  aliases: FoodAlias[];
  genericUnits: GenericUnit[];
  initialFavorite: boolean;
  isOwner: boolean;
  initialSubmittedForApproval?: boolean;
}

const DONUT_RADIUS = 38;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

export function FoodDetailView({
  userId,
  hideCalories,
  todayIso,
  defaultMeal,
  food: initialFood,
  units: initialUnits,
  aliases: initialAliases,
  genericUnits,
  initialFavorite,
  isOwner,
  initialSubmittedForApproval = false,
}: FoodDetailViewProps) {
  const router = useRouter();
  const [food, setFood] = useState(initialFood);
  const [units, setUnits] = useState(initialUnits);
  const [aliases, setAliases] = useState(initialAliases);
  const [submittedForApproval, setSubmittedForApproval] = useState(
    initialSubmittedForApproval,
  );
  const [editReviewOpen, setEditReviewOpen] = useState(false);
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  const servingOptions = useMemo<ServingOption[]>(() => {
    const options: ServingOption[] = [];
    const seenKeys = new Set<string>();

    for (const u of units) {
      if (seenKeys.has(u.unit)) continue;
      seenKeys.add(u.unit);
      options.push({
        key: u.unit,
        label: `1 ${u.unit}`,
        gramsPerUnit: Number(u.grams),
        sublabel: `per ${u.unit} (${Math.round(Number(u.grams))} g)`,
      });
    }

    const baseUnitLabel = food.is_liquid ? '100 ml' : '100 g';
    options.push({
      key: '__100g__',
      label: baseUnitLabel,
      gramsPerUnit: 100,
      sublabel: `per ${baseUnitLabel}`,
    });

    if (options.length === 1 && Number(food.default_serving_g) !== 100) {
      options.unshift({
        key: '__default__',
        label: food.default_serving_label,
        gramsPerUnit: Number(food.default_serving_g),
        sublabel: food.default_serving_label,
      });
    }

    // Add useful generic units (cup/bowl) for liquids or when few units exist
    for (const gu of genericUnits) {
      if (gu.unit === 'g' || gu.unit === 'ml') continue;
      if (seenKeys.has(gu.unit)) continue;
      if (options.length >= 4) break;
      if (gu.unit === 'cup' || (food.is_liquid && gu.unit === 'glass')) {
        seenKeys.add(gu.unit);
        options.push({
          key: gu.unit,
          label: `1 ${gu.unit}`,
          gramsPerUnit: Number(gu.grams),
          sublabel: `per ${gu.unit} (${Math.round(Number(gu.grams))} g est.)`,
        });
      }
    }

    return options.slice(0, 4);
  }, [
    food.default_serving_g,
    food.default_serving_label,
    food.is_liquid,
    genericUnits,
    units,
  ]);

  const [selectedKey, setSelectedKey] = useState<string>(
    servingOptions[0]?.key ?? '__100g__',
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [isFavorite, setIsFavorite] = useState<boolean>(initialFavorite);
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportStatus, setReportStatus] = useState<
    'idle' | 'submitting' | 'sent' | 'error'
  >('idle');
  const [reportError, setReportError] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    recordRecentFood(userId, toFoodSummary(food));
  }, [food, userId]);

  const activeOption =
    servingOptions.find((o) => o.key === selectedKey) ?? servingOptions[0];
  const totalGrams = round1((activeOption?.gramsPerUnit ?? 100) * quantity);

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

  const totalMacroGrams = round1(
    macros.protein_g + macros.carbs_g + macros.fat_g + macros.fiber_g,
  );

  const donutSegments = useMemo(() => {
    const raw = [
      { key: 'protein', value: macros.protein_g, colorClass: 'text-macro-protein' },
      { key: 'carbs', value: macros.carbs_g, colorClass: 'text-macro-carbs' },
      { key: 'fat', value: macros.fat_g, colorClass: 'text-macro-fat' },
      { key: 'fiber', value: macros.fiber_g, colorClass: 'text-macro-fiber' },
    ];
    let offset = 0;
    return raw.map((seg) => {
      const fraction = totalMacroGrams > 0 ? seg.value / totalMacroGrams : 0;
      const arc = fraction * DONUT_CIRCUMFERENCE;
      const length = arc > 3 ? arc - 2.5 : arc;
      const currentOffset = -offset;
      offset += arc;
      return {
        ...seg,
        dashArray: `${Math.max(0, length)} ${DONUT_CIRCUMFERENCE}`,
        dashOffset: currentOffset,
      };
    });
  }, [macros.carbs_g, macros.fat_g, macros.fiber_g, macros.protein_g, totalMacroGrams]);

  async function handleToggleFavorite() {
    if (favoriteBusy) return;
    const next = !isFavorite;
    setIsFavorite(next);
    setFavoriteBusy(true);
    try {
      await toggleFavoriteFoodClient(userId, food.id, next);
    } catch {
      setIsFavorite(!next);
    } finally {
      setFavoriteBusy(false);
    }
  }

  async function handleReportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReportError(null);
    setReportStatus('submitting');
    try {
      await submitFoodReportClient(userId, {
        foodId: food.id,
        reason: reportReason,
      });
      setReportStatus('sent');
      setReportReason('');
    } catch (err) {
      setReportStatus('error');
      setReportError(
        err instanceof Error ? err.message : 'Could not submit report. Please try again.',
      );
    }
  }

  async function handleDeleteCustomFood() {
    if (!isOwner || food.verified || deleting) return;
    setDeleting(true);
    try {
      await deleteCustomFoodClient(userId, food.id);
      router.push('/food');
      router.refresh();
    } catch {
      setDeleting(false);
    }
  }

  async function handleSubmitForApproval() {
    if (!isOwner || food.verified || submittedForApproval || submittingApproval) return;
    setApprovalError(null);
    setSubmittingApproval(true);
    try {
      await submitFoodForApprovalClient(userId, food.id);
      setSubmittedForApproval(true);
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Could not submit food for approval.',
      );
    } finally {
      setSubmittingApproval(false);
    }
  }

  function handleDetailsUpdated(details: OwnedFoodDetails) {
    setFood(details.food);
    setUnits(details.units);
    setAliases(details.aliases);
    setSubmittedForApproval(details.submittedForApproval);
    router.refresh();
  }

  const metaChips = [food.cuisine, food.brand].filter(Boolean);
  const perUnitHeading = food.is_liquid ? 'Per 100 ml' : 'Per 100 g';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && window.history.length > 1) {
              router.back();
            } else {
              router.push('/food/database');
            }
          }}
          aria-label="Go back"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleToggleFavorite}
          aria-pressed={isFavorite}
          className={cn(isFavorite && 'border-coral/40 bg-coral/10 text-coral')}
        >
          <Heart
            className="h-4 w-4"
            strokeWidth={1.9}
            fill={isFavorite ? 'currentColor' : 'none'}
          />
          {isFavorite ? 'Favorited' : 'Favorite'}
        </Button>
      </div>

      {/* Title & Badges */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {metaChips.length > 0 ? (
            <Badge variant="outline">{metaChips.join(' · ')}</Badge>
          ) : null}
          {food.verified ? (
            <Badge variant="emerald">
              <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2.2} />
              Verified
            </Badge>
          ) : food.source === 'ai' ? (
            <>
              <Badge variant="amber">
                <Sparkles className="h-3.5 w-3.5" />
                AI estimate
              </Badge>
              {food.confidence !== null &&
              Number(food.confidence) < AI_LOW_CONFIDENCE_THRESHOLD ? (
                <Badge variant="coral">Rough estimate, please check</Badge>
              ) : null}
            </>
          ) : (
            <Badge variant="amber">
              {food.source === 'user' ? 'Custom food' : 'Unverified'}
            </Badge>
          )}
        </div>

        <h2 className="text-2xl font-bold tracking-tight text-foreground">{food.name}</h2>

        {aliases.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            Also known as:{' '}
            <span className="font-medium text-foreground">
              {aliases.map((a) => a.alias).join(', ')}
            </span>
          </p>
        ) : null}

        {isOwner && !food.verified ? (
          <Card className="p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-foreground">
                  {submittedForApproval
                    ? 'Submitted for database approval'
                    : 'Private in My foods'}
                </p>
                <p className="text-muted-foreground">
                  {submittedForApproval
                    ? 'Pending review — it will be added to the shared food database once approved.'
                    : 'Only visible to you right now. Review details or submit for approval to add to the shared database.'}
                </p>
              </div>
              {submittedForApproval ? (
                <Badge variant="emerald" className="shrink-0">
                  <CheckCircle2 className="h-3 w-3" />
                  Pending
                </Badge>
              ) : null}
            </div>

            {approvalError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {approvalError}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditReviewOpen(true)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Review & edit
              </Button>

              {!submittedForApproval ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={submittingApproval}
                  onClick={() => void handleSubmitForApproval()}
                >
                  {submittingApproval ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Submit for approval
                </Button>
              ) : null}
            </div>
          </Card>
        ) : null}
      </section>

      {/* Hero Calorie Card */}
      <Card className="flex items-center justify-between p-5">
        {hideCalories ? (
          <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <EyeOff className="h-5 w-5 shrink-0 text-brand-text" strokeWidth={1.75} />
            <div>
              <p className="font-semibold text-foreground">Calorie numbers hidden</p>
              <p className="text-xs text-muted-foreground">
                Showing {totalGrams} {food.is_liquid ? 'ml' : 'g'} macro breakdown below
              </p>
            </div>
          </div>
        ) : (
          <>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-bold tracking-tight text-foreground">
                  {Math.round(macros.kcal)}
                </span>
                <span className="text-base font-semibold text-muted-foreground">
                  kcal
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {quantity === 1
                  ? activeOption?.sublabel
                  : `${quantity} × ${activeOption?.sublabel}`}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-brand-text">
              <Flame className="h-6 w-6" strokeWidth={1.85} />
            </div>
          </>
        )}
      </Card>

      {/* Serving Unit & Quantity Stepper */}
      <Card className="space-y-4 p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground">Serving size</span>
          <span className="text-xs font-medium text-muted-foreground">
            {totalGrams} {food.is_liquid ? 'ml' : 'g'} total
          </span>
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Select serving unit"
        >
          {servingOptions.map((option) => {
            const active = option.key === activeOption?.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setSelectedKey(option.key)}
                className={cn(
                  'min-h-[44px] flex-1 basis-[calc(50%-0.25rem)] rounded-full px-3 text-xs font-semibold transition-all active:scale-95',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-muted/40 text-foreground hover:bg-muted',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-border/60 pt-3">
          <span className="text-sm text-muted-foreground">Quantity</span>
          <div className="flex items-center gap-2 rounded-full bg-muted/60 p-1">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => setQuantity((q) => Math.max(0.5, round1(q - 0.5)))}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground shadow-xs hover:bg-muted active:scale-95"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-10 text-center text-base font-bold text-foreground">
              {quantity}
            </span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => setQuantity((q) => Math.min(20, round1(q + 0.5)))}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs hover:bg-primary-pressed active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => setReviewOpen(true)}
          className="w-full fab-shadow"
        >
          <Plus className="h-4 w-4" />
          Log to meal
        </Button>
      </Card>

      {/* Macronutrients Donut Card */}
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-foreground">Macronutrients</h3>
          <span className="text-xs text-muted-foreground">Per selected serving</span>
        </div>

        <div className="flex items-center gap-5">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={DONUT_RADIUS}
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                className="text-muted"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="50"
                  cy="50"
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={seg.dashArray}
                  strokeDashoffset={seg.dashOffset}
                  className={cn('transition-all duration-300', seg.colorClass)}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-sm font-bold text-foreground">
                {totalMacroGrams} g
              </span>
              <span className="text-[10px] text-muted-foreground">Macros</span>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-2">
            {[
              { label: 'Protein', value: macros.protein_g, dot: 'bg-macro-protein' },
              { label: 'Carbs', value: macros.carbs_g, dot: 'bg-macro-carbs' },
              { label: 'Fat', value: macros.fat_g, dot: 'bg-macro-fat' },
              { label: 'Fiber', value: macros.fiber_g, dot: 'bg-macro-fiber' },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <span className={cn('h-2.5 w-2.5 rounded-full', row.dot)} />
                  {row.label}
                </span>
                <span className="text-xs font-bold text-foreground">{row.value} g</span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Per 100 g / 100 ml Nutrition Facts */}
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-base font-semibold text-foreground">Nutrition facts</h3>
          <Badge variant="outline">{perUnitHeading}</Badge>
        </div>

        <div className="divide-y divide-border/60 text-sm">
          {!hideCalories ? (
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Calories</span>
              <span className="font-semibold text-foreground">
                {round1(Number(food.kcal_100))} kcal
              </span>
            </div>
          ) : null}
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Protein</span>
            <span className="font-semibold text-foreground">
              {round1(Number(food.protein_100))} g
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Carbohydrates</span>
            <span className="font-semibold text-foreground">
              {round1(Number(food.carbs_100))} g
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Fat</span>
            <span className="font-semibold text-foreground">
              {round1(Number(food.fat_100))} g
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">Fiber</span>
            <span className="font-semibold text-foreground">
              {round1(Number(food.fiber_100))} g
            </span>
          </div>
          {food.sugar_100 !== null ? (
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Sugars</span>
              <span className="font-semibold text-foreground">
                {round1(Number(food.sugar_100))} g
              </span>
            </div>
          ) : null}
          {food.sodium_mg_100 !== null ? (
            <div className="flex items-center justify-between py-2.5">
              <span className="text-muted-foreground">Sodium</span>
              <span className="font-semibold text-foreground">
                {Math.round(Number(food.sodium_mg_100))} mg
              </span>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Report / Manage Custom Food Actions */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setReportOpen((prev) => !prev);
              setReportStatus('idle');
              setReportError(null);
            }}
            className="text-xs text-muted-foreground"
          >
            <Flag className="h-3.5 w-3.5" />
            Report incorrect values
          </Button>

          {isOwner && !food.verified ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={deleting}
                  onClick={handleDeleteCustomFood}
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Confirm delete
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="text-xs text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete custom food
              </Button>
            )
          ) : null}
        </div>

        {reportOpen ? (
          <Card className="p-4">
            {reportStatus === 'sent' ? (
              <div className="flex items-center gap-2 text-sm font-medium text-brand-text">
                <Check className="h-4 w-4 shrink-0" />
                Thanks! Your report has been queued for review.
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-3">
                <label
                  htmlFor="food-report-reason"
                  className="block text-xs font-semibold text-foreground"
                >
                  What needs correcting?
                </label>
                <textarea
                  id="food-report-reason"
                  rows={2}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="e.g. Calories per 100g should be 140 kcal..."
                  className="w-full rounded-[14px] border border-input bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                  minLength={5}
                />
                {reportError ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {reportError}
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setReportOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={reportStatus === 'submitting'}
                  >
                    {reportStatus === 'submitting' ? 'Sending...' : 'Send report'}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        ) : null}
      </div>

      <ReviewMealSheet
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        userId={userId}
        logDate={todayIso}
        initialMeal={defaultMeal}
        initialItems={[
          {
            input: food.name,
            food_id: food.id,
            name: food.name,
            quantity: activeOption?.key === '__100g__' ? 100 * quantity : quantity,
            unit:
              activeOption?.key === '__100g__'
                ? food.is_liquid
                  ? 'ml'
                  : 'g'
                : activeOption?.key === '__default__'
                  ? 'serving'
                  : (activeOption?.key ?? 'serving'),
            grams: totalGrams,
            grams_per_unit:
              activeOption?.key === '__100g__' ? 1 : (activeOption?.gramsPerUnit ?? 100),
            kcal: macros.kcal,
            protein_g: macros.protein_g,
            carbs_g: macros.carbs_g,
            fat_g: macros.fat_g,
            fiber_g: macros.fiber_g,
            kcal_100: Number(food.kcal_100),
            protein_100: Number(food.protein_100),
            carbs_100: Number(food.carbs_100),
            fat_100: Number(food.fat_100),
            fiber_100: Number(food.fiber_100),
            source: food.source === 'ai' && !food.verified ? 'ai' : 'db',
            match_confidence:
              food.source === 'ai' && !food.verified && food.confidence !== null
                ? Number(food.confidence)
                : 1,
            needs_confirmation:
              food.source === 'ai' &&
              !food.verified &&
              food.confidence !== null &&
              Number(food.confidence) < AI_LOW_CONFIDENCE_THRESHOLD,
            unmatched: false,
            unit_assumed: false,
            low_confidence:
              food.source === 'ai' &&
              !food.verified &&
              food.confidence !== null &&
              Number(food.confidence) < AI_LOW_CONFIDENCE_THRESHOLD,
            food_verified: food.verified,
            alternatives: [],
            available_units: servingOptions.map((o) => ({
              unit:
                o.key === '__100g__'
                  ? food.is_liquid
                    ? 'ml'
                    : 'g'
                  : o.key === '__default__'
                    ? 'serving'
                    : o.key,
              grams: o.key === '__100g__' ? 1 : o.gramsPerUnit,
            })),
            assumptions: [],
          } satisfies ResolvedItem,
        ]}
        hideCalories={hideCalories}
        onSaved={() => {
          router.push(`/food?date=${todayIso}`);
        }}
      />

      <AiFoodReviewSheet
        open={editReviewOpen}
        onOpenChange={setEditReviewOpen}
        userId={userId}
        foodId={food.id}
        initialDetails={{
          food,
          units,
          aliases,
          submittedForApproval,
        }}
        onUpdated={handleDetailsUpdated}
      />
    </div>
  );
}
