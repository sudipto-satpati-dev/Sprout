'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  Check,
  CloudOff,
  Heart,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useOfflineSync } from '@/components/providers/offline-sync-provider';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  getMyFoodsClient,
  readRecentFoods,
  recordRecentFood,
  searchFoodsClient,
  toggleFavoriteFoodClient,
} from '@/features/food/client-queries';
import { ReviewMealSheet } from '@/features/food/components/review-meal-sheet';
import {
  fetchFoodUnitsForFood,
  getCachedFavoriteFoodsWithUnits,
} from '@/features/food/log-queries';
import type { FoodSummary } from '@/features/food/summary';
import type {
  AiResolutionStatus,
  ResolvedItem,
  ResolvedMeal,
} from '@/lib/food-engine/types';
import { resolveGramsForUnit } from '@/lib/food-engine/units';
import { computeMacrosForGrams } from '@/lib/nutrition';
import { readOfflineCachedFoods, upsertOfflineCachedFood } from '@/lib/offline/queue';
import type { CachedOfflineFood } from '@/lib/offline/types';
import { cn } from '@/lib/utils/cn';
import type { MealEnum } from '@/types';

type FoodTab = 'search' | 'recent' | 'favorites' | 'my';

const MEALS: { id: MealEnum; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];

const QUICK_CHIPS = ['Roti', 'Dal', 'Paneer', 'Egg', 'Oats', 'Banana'];
const SEARCH_DEBOUNCE_MS = 220;

interface FoodAddViewProps {
  userId: string;
  hideCalories: boolean;
  starterFoods: FoodSummary[];
  initialFavoriteIds: string[];
  initialMeal: MealEnum;
  logDate: string;
  existingMealLogIds: Partial<Record<MealEnum, string | null>>;
}

function buildResolvedItemFromFood(
  food: FoodSummary,
  units: { unit: string; grams: number }[],
): ResolvedItem {
  const preferredUnit = units[0]?.unit ?? (food.is_liquid ? 'ml' : 'serving');
  const unitInfo = resolveGramsForUnit({
    quantity: 1,
    unit: preferredUnit,
    foodUnits: units,
    defaultServingG: food.default_serving_g,
    isLiquid: food.is_liquid,
    explicitUnit: true,
    phraseLabel: food.name,
  });

  const macros = computeMacrosForGrams(food, unitInfo.totalGrams);

  return {
    input: food.name,
    food_id: food.id,
    name: food.name,
    quantity: 1,
    unit: unitInfo.unit,
    grams: macros.grams,
    grams_per_unit: unitInfo.gramsPerUnit,
    kcal: macros.kcal,
    protein_g: macros.protein_g,
    carbs_g: macros.carbs_g,
    fat_g: macros.fat_g,
    fiber_g: macros.fiber_g,
    kcal_100: food.kcal_100,
    protein_100: food.protein_100,
    carbs_100: food.carbs_100,
    fat_100: food.fat_100,
    fiber_100: food.fiber_100,
    source: food.source === 'ai' && !food.verified ? 'ai' : 'db',
    match_confidence: 1,
    needs_confirmation: false,
    unmatched: false,
    unit_assumed: unitInfo.assumed,
    food_verified: food.verified,
    alternatives: [],
    available_units: unitInfo.availableUnits,
    assumptions: unitInfo.assumptionNote ? [unitInfo.assumptionNote] : [],
  };
}

export function FoodAddView({
  userId,
  hideCalories,
  starterFoods,
  initialFavoriteIds,
  initialMeal,
  logDate,
  existingMealLogIds,
}: FoodAddViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isOnline } = useOfflineSync();

  const [selectedMeal, setSelectedMeal] = useState<MealEnum>(initialMeal);
  const [activeTab, setActiveTab] = useState<FoodTab>(isOnline ? 'search' : 'favorites');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(initialFavoriteIds);

  // Natural-language meal input state
  const [mealText, setMealText] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AiResolutionStatus>('ok');
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  // Staged foods from search/recents/favorites + Review sheet state
  const [stagedItems, setStagedItems] = useState<ResolvedItem[]>([]);
  const [addingFoodId, setAddingFoodId] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewItems, setReviewItems] = useState<ResolvedItem[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const recentQuery = useQuery({
    queryKey: ['foods', 'recent', userId],
    queryFn: () => {
      const offlineCached = readOfflineCachedFoods(userId, 'recent');
      if (offlineCached.length > 0) return offlineCached;
      return readRecentFoods(userId).map((f) => ({ ...f, units: [] }));
    },
    enabled: activeTab === 'recent',
    staleTime: Infinity,
  });

  const searchEnabled = activeTab === 'search' && debouncedQuery.length >= 2 && isOnline;
  const searchQuery = useQuery({
    queryKey: ['foods', 'search', debouncedQuery.toLowerCase()],
    queryFn: () => searchFoodsClient(debouncedQuery, 25),
    enabled: searchEnabled,
    staleTime: 60 * 1000,
  });

  const favoritesQuery = useQuery({
    queryKey: ['foods', 'favorites-with-units', userId],
    queryFn: () => getCachedFavoriteFoodsWithUnits(userId),
    enabled: activeTab === 'favorites',
    staleTime: 30 * 1000,
  });

  const myFoodsQuery = useQuery({
    queryKey: ['foods', 'my', userId],
    queryFn: () => getMyFoodsClient(userId),
    enabled: activeTab === 'my' && isOnline,
    staleTime: 30 * 1000,
  });

  const favoriteMutation = useMutation({
    mutationFn: ({ foodId, nextFavorite }: { foodId: string; nextFavorite: boolean }) =>
      toggleFavoriteFoodClient(userId, foodId, nextFavorite),
    onMutate: async ({ foodId, nextFavorite }) => {
      const prevIds = favoriteIds;
      setFavoriteIds((cur) =>
        nextFavorite
          ? cur.includes(foodId)
            ? cur
            : [...cur, foodId]
          : cur.filter((id) => id !== foodId),
      );
      return { prevIds };
    },
    onError: (_err, _vars, context) => {
      if (context?.prevIds) {
        setFavoriteIds(context.prevIds);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: ['foods', 'favorites-with-units', userId],
      });
    },
  });

  async function handleResolveText() {
    const trimmed = mealText.trim();
    if (!trimmed || resolving || !isOnline) return;
    setResolveError(null);
    setAiStatus('ok');
    setAiMessage(null);
    setResolving(true);

    try {
      const res = await fetch('/api/food/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          meal_type: selectedMeal,
          date: logDate,
        }),
      });

      const data = (await res.json()) as ResolvedMeal | { error?: { message?: string } };

      if (!res.ok) {
        const msg =
          'error' in data && data.error?.message
            ? data.error.message
            : 'Could not parse meal text.';
        setResolveError(msg);
        return;
      }

      const resolved = data as ResolvedMeal;
      if (resolved.ai_status && resolved.ai_status !== 'ok') {
        setAiStatus(resolved.ai_status);
        setAiMessage(resolved.ai_message ?? null);
      }

      if (!resolved.items || resolved.items.length === 0) {
        setResolveError('No food items detected. Try typing e.g. "2 roti, 1 bowl dal".');
        return;
      }

      if (resolved.items.some((item) => item.source === 'ai')) {
        void queryClient.invalidateQueries({ queryKey: ['foods', 'my', userId] });
      }

      setReviewItems(resolved.items);
      setReviewOpen(true);
    } catch {
      setResolveError(
        'Network issue while resolving. Try picking from Favorites or Recents.',
      );
    } finally {
      setResolving(false);
    }
  }

  async function handleStageFood(food: FoodSummary | CachedOfflineFood) {
    setAddingFoodId(food.id);
    try {
      let units: { unit: string; grams: number }[] =
        'units' in food && Array.isArray(food.units) ? food.units : [];

      if (units.length === 0 && isOnline) {
        units = await fetchFoodUnitsForFood(food.id);
      }

      recordRecentFood(userId, food);
      upsertOfflineCachedFood(userId, 'recent', { ...food, units });

      const item = buildResolvedItemFromFood(food, units);
      setStagedItems((prev) => [...prev, item]);
    } finally {
      setAddingFoodId(null);
    }
  }

  const stagedTotals = useMemo(() => {
    return Math.round(stagedItems.reduce((sum, item) => sum + item.kcal, 0));
  }, [stagedItems]);

  const activeItems: (FoodSummary | CachedOfflineFood)[] =
    activeTab === 'search'
      ? searchEnabled
        ? (searchQuery.data?.items ?? [])
        : starterFoods
      : activeTab === 'recent'
        ? (recentQuery.data ?? [])
        : activeTab === 'favorites'
          ? (favoritesQuery.data ?? [])
          : (myFoodsQuery.data ?? []);

  const isLoadingList =
    (activeTab === 'search' && searchEnabled && searchQuery.isLoading) ||
    (activeTab === 'favorites' && favoritesQuery.isLoading) ||
    (activeTab === 'my' && isOnline && myFoodsQuery.isLoading);

  const listError =
    activeTab === 'search' && searchEnabled
      ? searchQuery.error
      : activeTab === 'favorites'
        ? favoritesQuery.error
        : activeTab === 'my'
          ? myFoodsQuery.error
          : null;

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            href={`/food?date=${logDate}`}
            aria-label="Back to Food diary"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">Add food</h2>
            <p className="text-xs text-muted-foreground">Type a meal or pick from DB</p>
          </div>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link href="/food/custom">
            <Plus className="h-4 w-4" />
            Custom
          </Link>
        </Button>
      </div>

      {/* Meal Slot Selector Pills */}
      <div
        role="radiogroup"
        aria-label="Target meal"
        className="flex items-center gap-2 overflow-x-auto touch-pan-x pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {MEALS.map((m) => {
          const active = selectedMeal === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSelectedMeal(m.id)}
              className={cn(
                'min-h-[44px] shrink-0 rounded-full px-4 text-sm font-semibold transition-all active:scale-95',
                active
                  ? 'bg-emerald text-[#043927] shadow-xs'
                  : 'border border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Quick Meal Parser Card */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-text">
            <Sparkles className="h-3.5 w-3.5" />
            Quick meal log
          </span>
          {!isOnline ? (
            <Badge variant="amber" className="text-[10px]">
              <CloudOff className="h-3 w-3" />
              Needs network
            </Badge>
          ) : null}
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={mealText}
            onChange={(e) => {
              setMealText(e.target.value);
              if (resolveError) setResolveError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleResolveText();
              }
            }}
            disabled={!isOnline || resolving}
            placeholder={
              isOnline
                ? 'Type what you ate, e.g. 2 roti, 1 bowl dal, paneer bhurji'
                : 'Offline — pick from Favorites or Recents below'
            }
            aria-label="Describe what you ate"
            className="flex-1 resize-none rounded-[14px] border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          />
          <Button
            type="button"
            size="icon"
            disabled={!isOnline || resolving || mealText.trim().length === 0}
            onClick={() => void handleResolveText()}
            aria-label="Parse meal text"
            className="h-12 w-12 shrink-0 rounded-full fab-shadow"
          >
            {resolving ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ArrowUp className="h-5 w-5" />
            )}
          </Button>
        </div>

        {resolveError ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {resolveError}
          </p>
        ) : null}

        {aiStatus !== 'ok' && !reviewOpen ? (
          <p
            role="status"
            className="text-xs font-medium text-amber-700 dark:text-amber-300"
          >
            {aiMessage ??
              (aiStatus === 'quota'
                ? 'Daily AI limit reached — search DB or add manually below.'
                : 'AI unavailable — search DB or add manually below.')}
          </p>
        ) : null}
      </Card>

      {/* Source Tabs */}
      <div
        role="tablist"
        aria-label="Food source tabs"
        className="grid grid-cols-4 gap-1 rounded-full bg-muted p-1"
      >
        {(
          [
            { id: 'search', label: 'Search' },
            { id: 'recent', label: 'Recent' },
            { id: 'favorites', label: 'Favorites' },
            { id: 'my', label: 'My foods' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'min-h-[44px] rounded-full px-2 text-xs font-semibold transition-all',
                active
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search Box */}
      {activeTab === 'search' ? (
        <div className="space-y-2">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-4 h-4 w-4 text-muted-foreground"
              strokeWidth={1.9}
            />
            <Input
              type="text"
              role="searchbox"
              inputMode="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search foods, brands, or dishes..."
              aria-label="Search foods"
              className="pl-11 pr-11"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setDebouncedQuery('');
                }}
                aria-label="Clear search"
                className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {query.trim().length < 2 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto touch-pan-x pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setQuery(chip)}
                  className="min-h-[36px] shrink-0 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:border-emerald/50 hover:text-foreground"
                >
                  {chip}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Error */}
      {listError ? (
        <Card className="p-5 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-destructive" />
          <p className="mt-2 text-sm font-semibold text-foreground">
            Could not load foods
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {listError instanceof Error ? listError.message : 'Try again shortly.'}
          </p>
        </Card>
      ) : null}

      {/* Loading */}
      {isLoadingList ? (
        <Card className="divide-y divide-border/60 p-0 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-3 p-4">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-52" />
              </div>
              <Skeleton className="h-10 w-10 rounded-full" />
            </div>
          ))}
        </Card>
      ) : null}

      {/* List */}
      {!isLoadingList && !listError && activeItems.length > 0 ? (
        <Card className="divide-y divide-border/60 p-0 overflow-hidden">
          {activeItems.map((food) => {
            const isFav = favoriteSet.has(food.id);
            const isStaged = stagedItems.some((it) => it.food_id === food.id);
            const unitLabel = food.is_liquid ? '100 ml' : '100 g';

            return (
              <div
                key={food.id}
                className="flex items-center justify-between gap-2 px-4 py-3"
              >
                <Link
                  href={`/food/${food.id}`}
                  className="min-w-0 flex-1 rounded-lg py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[15px] font-semibold text-foreground">
                      {food.name}
                    </span>
                    {food.verified ? (
                      <BadgeCheck
                        className="h-4 w-4 shrink-0 text-emerald"
                        strokeWidth={2.2}
                      />
                    ) : food.source === 'ai' ? (
                      <Badge variant="amber" className="shrink-0 px-2 py-0 text-[10px]">
                        <Sparkles className="h-2.5 w-2.5" />
                        AI estimate
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {[food.brand, food.cuisine].filter(Boolean).join(' · ') ||
                      'Database staple'}{' '}
                    · {food.default_serving_label}
                  </p>
                  {!hideCalories ? (
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                      per {unitLabel}, {Math.round(food.kcal_100)} kcal
                    </p>
                  ) : null}
                </Link>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={
                      isFav ? `Unfavorite ${food.name}` : `Favorite ${food.name}`
                    }
                    disabled={!isOnline}
                    onClick={() =>
                      favoriteMutation.mutate({ foodId: food.id, nextFavorite: !isFav })
                    }
                    className={cn(
                      'flex h-11 w-11 items-center justify-center rounded-full transition-colors disabled:opacity-40',
                      isFav
                        ? 'text-coral'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Heart className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
                  </button>

                  <button
                    type="button"
                    aria-label={`Add ${food.name} to ${selectedMeal}`}
                    disabled={addingFoodId === food.id}
                    onClick={() => void handleStageFood(food)}
                    className={cn(
                      'flex h-11 w-11 items-center justify-center rounded-full transition-all active:scale-95',
                      isStaged
                        ? 'bg-emerald text-[#043927]'
                        : 'bg-primary-soft text-brand-text hover:bg-emerald/20',
                    )}
                  >
                    {addingFoodId === food.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isStaged ? (
                      <Check className="h-4 w-4" strokeWidth={2.4} />
                    ) : (
                      <Plus className="h-5 w-5" strokeWidth={2.2} />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </Card>
      ) : null}

      {/* Empty States */}
      {!isLoadingList && !listError && activeItems.length === 0 ? (
        <EmptyState
          title={
            activeTab === 'search'
              ? `No matches for "${debouncedQuery}"`
              : activeTab === 'recent'
                ? 'No recent foods yet'
                : activeTab === 'favorites'
                  ? 'No favorites saved yet'
                  : 'No custom foods yet'
          }
          description={
            activeTab === 'search'
              ? 'Try another spelling or add it as a custom food.'
              : 'Star your go-to foods so they stay available even offline.'
          }
          imageSrc="/empty-states/no-meals-logged.png"
          imageAlt="Empty food list"
        />
      ) : null}

      {/* Staged Tray Sticky Bar */}
      {stagedItems.length > 0 ? (
        <div className="fixed bottom-20 left-0 right-0 z-40 mx-auto max-w-md px-4">
          <div className="flex items-center justify-between gap-3 rounded-[20px] border border-border bg-card px-4 py-3 shadow-lg ambient-card">
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">
                {stagedItems.length} {stagedItems.length === 1 ? 'item' : 'items'}
                {!hideCalories ? `, ${stagedTotals} kcal` : ''}
              </p>
              <p className="text-xs text-muted-foreground">
                Tap Review to adjust portions
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStagedItems([])}
                aria-label="Clear staged items"
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setAiStatus('ok');
                  setAiMessage(null);
                  setReviewItems(stagedItems);
                  setReviewOpen(true);
                }}
                className="fab-shadow"
              >
                Review
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ReviewMealSheet
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        userId={userId}
        logDate={logDate}
        initialMeal={selectedMeal}
        initialItems={reviewItems}
        existingMealLogIds={existingMealLogIds}
        hideCalories={hideCalories}
        aiStatus={aiStatus}
        aiMessage={aiMessage}
        onSaved={() => {
          setStagedItems([]);
          setMealText('');
          setAiStatus('ok');
          setAiMessage(null);
          router.push(`/food?date=${logDate}`);
        }}
      />
    </div>
  );
}
