'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChefHat,
  Clock,
  Heart,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Utensils,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FinishCookingSheet } from '@/features/cook/components/finish-cooking-sheet';
import { getRecipeGradient } from '@/features/cook/components/recipe-visual-card';
import {
  addShoppingItemsWithOffline,
  ensureRecipeSavedInDb,
  findCachedAiRecipeById,
  getCookOverviewClient,
  logRecipeAsMealAndDeductPantry,
  readCookSnapshot,
  submitRecipeForLibraryReview,
  toggleRecipeFavorite,
} from '@/features/cook/queries';
import type { CookOverviewData, RecipeView } from '@/features/cook/types';
import { computePantryMatch, round1 } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { MealEnum } from '@/types';

interface RecipeDetailViewProps {
  userId: string;
  todayIso: string;
  recipeId: string;
  hideCalories: boolean;
  initialRecipe: RecipeView | null;
  initialOverview: CookOverviewData | null;
}

export function RecipeDetailView({
  userId,
  todayIso,
  recipeId,
  hideCalories,
  initialRecipe,
  initialOverview,
}: RecipeDetailViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: overview } = useQuery({
    queryKey: ['cook-overview', userId, todayIso],
    queryFn: () => getCookOverviewClient(userId, todayIso),
    initialData: initialOverview ?? readCookSnapshot(userId) ?? undefined,
    staleTime: 30_000,
  });

  const resolvedRecipe: RecipeView | null = useMemo(() => {
    const fromOverview = overview?.recipes.find((r) => r.id === recipeId);
    if (fromOverview) return fromOverview;
    if (initialRecipe) return initialRecipe;
    return findCachedAiRecipeById(userId, recipeId);
  }, [overview, initialRecipe, userId, recipeId]);

  const [servings, setServings] = useState<number>(
    resolvedRecipe?.servings ?? 2,
  );
  const [favoritePending, setFavoritePending] = useState(false);
  const [reviewPending, setReviewPending] = useState(false);
  const [submittedForReview, setSubmittedForReview] = useState(
    resolvedRecipe?.review_status === 'pending_review',
  );
  const [addedToListNames, setAddedToListNames] = useState<Set<string>>(new Set());
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  if (!resolvedRecipe) {
    return (
      <div className="space-y-4">
        <Link
          href="/cook"
          className="inline-flex h-10 items-center gap-1.5 text-sm font-semibold text-brand-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Cook
        </Link>
        <Card className="p-6 text-center space-y-3">
          <p className="text-base font-bold text-foreground">Recipe not found</p>
          <p className="text-sm text-muted-foreground">
            This suggestion may have expired before it was saved. Generate fresh ideas from your pantry.
          </p>
          <Button asChild className="rounded-full">
            <Link href="/cook">Browse recipes</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const recipe = resolvedRecipe;
  const pantryItems = overview?.pantryItems ?? [];
  const liveMatch = computePantryMatch(recipe.ingredients, pantryItems, todayIso);
  const scaleFactor = servings / Math.max(1, recipe.servings);
  const totalMin = (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0);
  const missingItems = liveMatch.missing;

  async function handleToggleFavorite() {
    if (favoritePending) return;
    setFavoritePending(true);
    setBanner(null);
    try {
      const nextFav = !recipe.is_favorite;
      await toggleRecipeFavorite(userId, recipe, nextFav);
      setBanner(nextFav ? 'Saved to your recipes.' : 'Removed from saved recipes.');
      await queryClient.invalidateQueries({ queryKey: ['cook-overview', userId, todayIso] });
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Could not update favorite.');
    } finally {
      setFavoritePending(false);
    }
  }

  async function handleAddSingleMissing(name: string, quantity: number, unit: string) {
    let linkedRecipeId: string | null = null;
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        linkedRecipeId = await ensureRecipeSavedInDb(userId, recipe);
      } catch {
        linkedRecipeId = null;
      }
    }
    await addShoppingItemsWithOffline(userId, [
      {
        name,
        quantity: round1(quantity * scaleFactor),
        unit,
        recipe_id: linkedRecipeId,
      },
    ]);
    setAddedToListNames((prev) => new Set([...prev, name.toLowerCase()]));
    setBanner(`Added ${name} to your shopping list.`);
    void queryClient.invalidateQueries({ queryKey: ['cook-overview', userId, todayIso] });
  }

  async function handleAddAllMissing() {
    if (missingItems.length === 0) return;
    let linkedRecipeId: string | null = null;
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      try {
        linkedRecipeId = await ensureRecipeSavedInDb(userId, recipe);
      } catch {
        linkedRecipeId = null;
      }
    }
    await addShoppingItemsWithOffline(
      userId,
      missingItems.map((m) => ({
        name: m.ingredient.name,
        quantity: round1(m.ingredient.quantity * scaleFactor),
        unit: m.ingredient.unit,
        recipe_id: linkedRecipeId,
      })),
    );
    setAddedToListNames(
      new Set(missingItems.map((m) => m.ingredient.name.toLowerCase())),
    );
    setBanner(`Added ${missingItems.length} missing ingredients to shopping list.`);
    void queryClient.invalidateQueries({ queryKey: ['cook-overview', userId, todayIso] });
  }

  async function handleConfirmLogMeal(payload: {
    meal: MealEnum;
    servings: number;
    deductPantry: boolean;
    rating: number | null;
  }) {
    const res = await logRecipeAsMealAndDeductPantry({
      userId,
      recipe,
      meal: payload.meal,
      logDate: todayIso,
      servings: payload.servings,
      deductPantry: payload.deductPantry,
      pantryItems,
      rating: payload.rating,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['cook-overview', userId, todayIso] }),
      queryClient.invalidateQueries({ queryKey: ['diary-day', userId, todayIso] }),
    ]);
    setBanner(
      res.queued
        ? 'Logged offline — will sync when connected.'
        : res.deductedCount > 0
          ? `Logged as home-cooked meal and updated ${res.deductedCount} pantry ${res.deductedCount === 1 ? 'item' : 'items'}.`
          : 'Logged as home-cooked meal!',
    );
  }

  return (
    <div className="space-y-5 pb-24">
      {/* Hero Banner */}
      <div
        className={cn(
          'relative rounded-[24px] border border-border/60 bg-gradient-to-br p-5 pt-4 ambient-card',
          getRecipeGradient(recipe.cuisine),
        )}
      >
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-card/85 backdrop-blur-md text-foreground shadow-xs active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFavorite()}
            disabled={favoritePending}
            aria-label={recipe.is_favorite ? 'Remove from saved' : 'Save recipe'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-card/85 backdrop-blur-md text-foreground shadow-xs active:scale-95"
          >
            <Heart
              className={cn(
                'h-5 w-5',
                recipe.is_favorite ? 'fill-coral text-coral' : 'text-foreground',
              )}
            />
          </button>
        </div>

        <div className="mt-5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {recipe.cuisine ? (
              <span className="rounded-full bg-card/85 px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                {recipe.cuisine}
              </span>
            ) : null}
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full bg-card/85 px-2.5 py-0.5 text-[11px] font-semibold',
                recipe.source === 'ai' && !recipe.verified
                  ? 'text-macro-protein'
                  : 'text-brand-text',
              )}
            >
              {recipe.source === 'ai' && !recipe.verified ? (
                <>
                  <Sparkles className="h-3 w-3" />
                  {submittedForReview || recipe.review_status === 'pending_review'
                    ? 'AI generated · Pending review'
                    : 'AI generated'}
                </>
              ) : (
                <>
                  <ChefHat className="h-3 w-3" />
                  {recipe.source === 'curated' || recipe.verified
                    ? 'Library verified'
                    : submittedForReview || recipe.review_status === 'pending_review'
                      ? 'My recipe · Pending review'
                      : 'My recipe'}
                </>
              )}
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {recipe.title}
          </h1>

          {recipe.description ? (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {recipe.description}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-brand-text" />
              {totalMin > 0 ? `${totalMin} min` : 'No-cook'}
            </span>
            <span className="inline-flex items-center gap-1.5 capitalize">
              <Utensils className="h-4 w-4 text-brand-text" />
              {recipe.difficulty}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {recipe.servings} base {recipe.servings === 1 ? 'serving' : 'servings'}
            </span>
          </div>
        </div>
      </div>

      {banner ? (
        <div
          role="status"
          className="rounded-[16px] border border-emerald/30 bg-primary-soft px-4 py-2.5 text-xs font-semibold text-brand-text"
        >
          {banner}
        </div>
      ) : null}

      {/* Nutrition Card */}
      <Card className="p-4 space-y-3">
        {!hideCalories ? (
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-foreground">
              {Math.round(recipe.kcal_per_serving)} kcal
            </span>
            <span className="text-xs font-medium text-muted-foreground">per serving</span>
          </div>
        ) : (
          <p className="text-sm font-semibold text-foreground">
            Macros per serving
          </p>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-[14px] bg-background px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">Protein</p>
            <p className="text-base font-bold text-macro-protein">
              {round1(recipe.protein_per_serving)} g
            </p>
          </div>
          <div className="rounded-[14px] bg-background px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">Carbs</p>
            <p className="text-base font-bold text-macro-carbs">
              {round1(recipe.carbs_per_serving)} g
            </p>
          </div>
          <div className="rounded-[14px] bg-background px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">Fat</p>
            <p className="text-base font-bold text-macro-fat">
              {round1(recipe.fat_per_serving)} g
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-text" />
            <span>Calculated from our food database</span>
          </div>
          {recipe.source === 'user' &&
          !recipe.verified &&
          !submittedForReview &&
          recipe.review_status === 'private' ? (
            <button
              type="button"
              disabled={reviewPending}
              onClick={async () => {
                setReviewPending(true);
                try {
                  await submitRecipeForLibraryReview(userId, recipe.id);
                  setSubmittedForReview(true);
                  setBanner('Submitted to the recipe library for review.');
                  void queryClient.invalidateQueries({
                    queryKey: ['cook-overview', userId, todayIso],
                  });
                } finally {
                  setReviewPending(false);
                }
              }}
              className="text-[11px] font-semibold text-brand-text hover:underline disabled:opacity-50"
            >
              {reviewPending ? 'Submitting...' : 'Submit for library review'}
            </button>
          ) : null}
        </div>
      </Card>

      {/* Servings Stepper */}
      <Card className="px-4 py-3 flex items-center justify-between">
        <span className="text-sm font-bold text-foreground">Scale servings</span>
        <div className="flex items-center gap-2 rounded-full bg-background p-1 border border-border/60">
          <button
            type="button"
            aria-label="Decrease servings"
            onClick={() => setServings((s) => Math.max(1, s - 1))}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-foreground shadow-xs active:scale-95"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-7 text-center text-sm font-bold text-foreground">
            {servings}
          </span>
          <button
            type="button"
            aria-label="Increase servings"
            onClick={() => setServings((s) => Math.min(12, s + 1))}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald text-[#043927] shadow-xs active:scale-95"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </Card>

      {/* Ingredients */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">Ingredients</h2>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-brand-text">
              {liveMatch.haveCount} of {liveMatch.totalCount} in pantry
            </span>
          </div>
        </div>

        <Card className="divide-y divide-border/60 px-4">
          {[...liveMatch.have, ...liveMatch.missing].map((entry) => {
            const scaledQty = round1(entry.ingredient.quantity * scaleFactor);
            const alreadyAdded = addedToListNames.has(
              entry.ingredient.name.toLowerCase(),
            );

            return (
              <div
                key={`${entry.ingredient.name}-${entry.ingredient.unit}`}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                      entry.inPantry
                        ? 'bg-primary-soft text-brand-text'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                    )}
                  >
                    {entry.inPantry ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {entry.ingredient.name}
                      {entry.ingredient.optional ? (
                        <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                          (optional)
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {scaledQty} {entry.ingredient.unit} (
                      {Math.round(entry.ingredient.grams * scaleFactor)} g)
                    </p>
                  </div>
                </div>

                {entry.inPantry ? (
                  <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-brand-text">
                    You have it
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() =>
                      void handleAddSingleMissing(
                        entry.ingredient.name,
                        entry.ingredient.quantity,
                        entry.ingredient.unit,
                      )
                    }
                    className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-brand-text hover:bg-muted disabled:opacity-60 active:scale-95"
                  >
                    {alreadyAdded ? 'Added' : 'Add to list'}
                  </button>
                )}
              </div>
            );
          })}
        </Card>

        {missingItems.length > 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleAddAllMissing()}
            className="h-11 w-full rounded-full text-xs font-semibold"
          >
            <ShoppingCart className="h-4 w-4" />
            Add all {missingItems.length} missing to shopping list
          </Button>
        ) : null}
      </section>

      {/* Steps */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-foreground">Steps</h2>
        <Card className="p-4 space-y-4">
          {recipe.steps.map((step) => (
            <div key={step.n} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-brand-text">
                {step.n}
              </span>
              <div className="space-y-1">
                <p className="text-sm text-foreground leading-relaxed">{step.text}</p>
                {step.timer_seconds ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {Math.max(1, Math.round(step.timer_seconds / 60))} min timer
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-18 left-1/2 z-40 flex w-full max-w-md -translate-x-1/2 items-center gap-3 border-t border-border/60 bg-background/95 px-4 py-3 backdrop-blur-md">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setLogSheetOpen(true)}
          className="h-12 flex-1 rounded-full text-sm font-semibold"
        >
          Log as meal
        </Button>
        <Button
          type="button"
          onClick={() => router.push(`/cook/mode/${recipe.id}?servings=${servings}`)}
          className="h-12 flex-1 rounded-full text-sm font-semibold fab-shadow"
        >
          <Play className="h-4 w-4 fill-current" />
          Start cooking
        </Button>
      </div>

      <FinishCookingSheet
        open={logSheetOpen}
        onOpenChange={setLogSheetOpen}
        recipe={recipe}
        pantryItems={pantryItems}
        homeCookedThisMonth={overview?.homeCookingStats.homeCookedThisMonth ?? 0}
        hideCalories={hideCalories}
        initialServings={1}
        onConfirmLog={handleConfirmLogMeal}
      />
    </div>
  );
}
