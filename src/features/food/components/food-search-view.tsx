'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Plus, Search, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  getFavoriteFoodsClient,
  getMyFoodsClient,
  readRecentFoods,
  recordRecentFood,
  searchFoodsClient,
  toggleFavoriteFoodClient,
} from '@/features/food/client-queries';
import type { FoodSummary } from '@/features/food/summary';
import { FoodRowCard } from '@/features/food/components/food-row-card';
import { cn } from '@/lib/utils/cn';

type FoodTab = 'search' | 'recent' | 'favorites' | 'my';

const QUICK_CHIPS = ['Roti', 'Chapati', 'Dal', 'Paneer', 'Egg', 'Oats', 'Banana'];
const SEARCH_DEBOUNCE_MS = 220;

interface FoodSearchViewProps {
  userId: string;
  hideCalories: boolean;
  starterFoods: FoodSummary[];
  initialFavoriteIds: string[];
}

export function FoodSearchView({
  userId,
  hideCalories,
  starterFoods,
  initialFavoriteIds,
}: FoodSearchViewProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<FoodTab>('search');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(initialFavoriteIds);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const recentQuery = useQuery({
    queryKey: ['foods', 'recent', userId],
    queryFn: () => readRecentFoods(userId),
    enabled: activeTab === 'recent',
    staleTime: Infinity,
  });

  const searchEnabled = activeTab === 'search' && debouncedQuery.length >= 2;
  const searchQuery = useQuery({
    queryKey: ['foods', 'search', debouncedQuery.toLowerCase()],
    queryFn: () => searchFoodsClient(debouncedQuery, 25),
    enabled: searchEnabled,
    staleTime: 60 * 1000,
  });

  const favoritesQuery = useQuery({
    queryKey: ['foods', 'favorites', userId],
    queryFn: () => getFavoriteFoodsClient(userId),
    enabled: activeTab === 'favorites',
    staleTime: 30 * 1000,
  });

  const myFoodsQuery = useQuery({
    queryKey: ['foods', 'my', userId],
    queryFn: () => getMyFoodsClient(userId),
    enabled: activeTab === 'my',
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
      void queryClient.invalidateQueries({ queryKey: ['foods', 'favorites', userId] });
    },
  });

  function handleToggleFavorite(foodId: string, nextFavorite: boolean) {
    favoriteMutation.mutate({ foodId, nextFavorite });
  }

  function handleInspectFood(food: FoodSummary) {
    const updated = recordRecentFood(userId, food);
    queryClient.setQueryData(['foods', 'recent', userId], updated);
  }

  const tabs: { id: FoodTab; label: string }[] = [
    { id: 'search', label: 'Search' },
    { id: 'recent', label: 'Recent' },
    { id: 'favorites', label: 'Favorites' },
    { id: 'my', label: 'My foods' },
  ];

  const isTypingDebounce =
    activeTab === 'search' && query.trim().length >= 2 && query.trim() !== debouncedQuery;

  const activeItems: FoodSummary[] =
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
    (activeTab === 'search' &&
      (isTypingDebounce || (searchEnabled && searchQuery.isLoading))) ||
    (activeTab === 'favorites' && favoritesQuery.isLoading) ||
    (activeTab === 'my' && myFoodsQuery.isLoading);

  const listError =
    activeTab === 'search' && searchEnabled
      ? searchQuery.error
      : activeTab === 'favorites'
        ? favoritesQuery.error
        : activeTab === 'my'
          ? myFoodsQuery.error
          : null;

  return (
    <div className="space-y-4">
      {/* Header & Create Custom CTA */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/food"
            aria-label="Back to Food diary"
            className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Food database
            </h2>
            <p className="text-xs text-muted-foreground truncate">
              Verified staples, regional dishes & custom foods
            </p>
          </div>
        </div>
        <Button asChild variant="secondary" size="sm" className="shrink-0">
          <Link href="/food/custom">
            <Plus className="h-4 w-4" strokeWidth={2} />
            Custom
          </Link>
        </Button>
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Food source tabs"
        className="grid grid-cols-4 gap-1 rounded-full bg-muted p-1"
      >
        {tabs.map((tab) => {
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

      {/* Search Bar & Quick Chips (Search Tab) */}
      {activeTab === 'search' ? (
        <div className="space-y-2.5">
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-4 h-4 w-4 text-muted-foreground"
              strokeWidth={1.9}
            />
            <Input
              type="text"
              role="searchbox"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chapati, dal, oats, banana..."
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
                className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {query.trim().length < 2 ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 overflow-x-auto touch-pan-x pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setQuery(chip)}
                    className="min-h-[36px] shrink-0 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-emerald/50 hover:text-foreground"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              {query.trim().length === 1 ? (
                <p className="px-1 text-xs text-muted-foreground">
                  Type 1 more letter to search 2,400+ foods
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-[14px] bg-muted/60 px-3 py-2 text-xs">
              <span className="font-semibold text-foreground">
                {isLoadingList
                  ? `Searching "${query.trim()}"...`
                  : searchQuery.data
                    ? `${searchQuery.data.items.length} ${searchQuery.data.items.length === 1 ? 'match' : 'matches'} for "${debouncedQuery}"`
                    : ''}
              </span>
              {searchQuery.data && !isLoadingList ? (
                <Badge variant="emerald">{searchQuery.data.durationMs} ms</Badge>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {/* Error State */}
      {listError ? (
        <Card className="p-5 text-center">
          <AlertCircle className="mx-auto h-7 w-7 text-destructive" strokeWidth={1.75} />
          <p className="mt-2 text-sm font-semibold text-foreground">
            Could not load foods
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {listError instanceof Error
              ? listError.message
              : 'Please check your connection and try again.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => {
              if (activeTab === 'search') void searchQuery.refetch();
              if (activeTab === 'favorites') void favoritesQuery.refetch();
              if (activeTab === 'my') void myFoodsQuery.refetch();
            }}
          >
            Try again
          </Button>
        </Card>
      ) : null}

      {/* Loading Skeletons */}
      {isLoadingList ? (
        <Card className="divide-y divide-border/60 p-0 overflow-hidden">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center justify-between gap-3 p-4">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-9 w-9 rounded-full" />
            </div>
          ))}
        </Card>
      ) : null}

      {/* Results List */}
      {!isLoadingList && !listError && activeItems.length > 0 ? (
        <div className="space-y-2">
          {activeTab === 'search' && !searchEnabled ? (
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-muted-foreground">
                Popular staples
              </span>
              <Badge variant="emerald">Verified DB</Badge>
            </div>
          ) : null}
          <Card className="divide-y divide-border/60 p-0 overflow-hidden">
            {activeItems.map((food) => (
              <FoodRowCard
                key={food.id}
                food={food}
                isFavorite={favoriteSet.has(food.id)}
                hideCalories={hideCalories}
                onToggleFavorite={handleToggleFavorite}
                onInspect={handleInspectFood}
              />
            ))}
          </Card>
        </div>
      ) : null}

      {/* Empty States */}
      {!isLoadingList && !listError && activeItems.length === 0 ? (
        activeTab === 'search' ? (
          <EmptyState
            title={`No matches for "${debouncedQuery}"`}
            description="Try another spelling or add it as your own custom food."
            imageSrc="/empty-states/no-meals-logged.png"
            imageAlt="Empty plate for unmatched food search"
            action={
              <Button asChild className="w-full" size="sm">
                <Link href={`/food/custom?name=${encodeURIComponent(debouncedQuery)}`}>
                  <Plus className="h-4 w-4" />
                  Create &ldquo;{debouncedQuery}&rdquo;
                </Link>
              </Button>
            }
          />
        ) : activeTab === 'recent' ? (
          <EmptyState
            title="No recent foods yet"
            description="Foods you inspect appear here for quick one-tap lookup."
            imageSrc="/empty-states/no-meals-logged.png"
            imageAlt="Empty plate waiting for recent foods"
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setActiveTab('search')}
              >
                Browse foods
              </Button>
            }
          />
        ) : activeTab === 'favorites' ? (
          <EmptyState
            title="No favorites saved yet"
            description="Tap the heart on any food to keep your go-to meals handy."
            imageSrc="/empty-states/no-meals-logged.png"
            imageAlt="Empty plate waiting for favorite foods"
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setActiveTab('search')}
              >
                Find foods
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No custom foods yet"
            description="Save homemade recipes or packaged items for instant reuse."
            imageSrc="/empty-states/empty-pantry.png"
            imageAlt="Empty pantry waiting for custom foods"
            action={
              <Button asChild size="sm" className="w-full">
                <Link href="/food/custom">
                  <Plus className="h-4 w-4" />
                  Create custom food
                </Link>
              </Button>
            }
          />
        )
      ) : null}

      {/* Quick meal log link */}
      <div className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-brand-text" strokeWidth={2} />
        <Link
          href="/food/add"
          className="font-medium text-brand-text hover:underline underline-offset-2"
        >
          Log a meal with natural language →
        </Link>
      </div>
    </div>
  );
}
