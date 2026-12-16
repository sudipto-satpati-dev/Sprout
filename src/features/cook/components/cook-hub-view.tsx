'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChefHat,
  Flame,
  Loader2,
  Pencil,
  Plus,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CustomRecipeSheet } from '@/features/cook/components/custom-recipe-sheet';
import { PantryItemSheet } from '@/features/cook/components/pantry-item-sheet';
import { RecipeSuggestionCard } from '@/features/cook/components/recipe-visual-card';
import {
  SuggestPreferencesSheet,
  type SuggestionPreferencesState,
} from '@/features/cook/components/suggest-preferences-sheet';
import {
  addPantryItemsFromQuickText,
  createCustomRecipe,
  deletePantryItemWithOffline,
  getCookOverviewClient,
  readCachedAiRecipes,
  readCookSnapshot,
  requestRecipeSuggestions,
  saveCachedAiRecipes,
  updateEatingOutAvgCost,
  upsertPantryItemWithOffline,
} from '@/features/cook/queries';
import { eatingOutCostSchema, pantryQuickAddSchema } from '@/features/cook/schemas';
import type {
  CookOverviewData,
  PantryItemView,
  RecipeView,
} from '@/features/cook/types';
import { COOKING_CATEGORIES, diffIsoDays, type CookingCategory } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

type CookSegment = 'suggestions' | 'pantry' | 'saved';
type FilterChipId =
  | 'all'
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'under20'
  | 'high_protein';

interface CookHubViewProps {
  userId: string;
  todayIso: string;
  hideCalories: boolean;
  initialTab?: CookSegment;
  initialData: CookOverviewData;
}

const FILTER_CHIPS: { id: FilterChipId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
  { id: 'under20', label: 'Under 20 min' },
  { id: 'high_protein', label: 'High protein' },
];

export function CookHubView({
  userId,
  todayIso,
  hideCalories,
  initialTab = 'suggestions',
  initialData,
}: CookHubViewProps) {
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['cook-overview', userId, todayIso], [userId, todayIso]);

  const { data: overview = initialData } = useQuery({
    queryKey,
    queryFn: () => getCookOverviewClient(userId, todayIso),
    initialData: initialData ?? readCookSnapshot(userId) ?? undefined,
    staleTime: 30_000,
  });

  const [segment, setSegment] = useState<CookSegment>(initialTab);
  const [activeFilter, setActiveFilter] = useState<FilterChipId>('all');

  // AI suggestions state
  const [aiRecipes, setAiRecipes] = useState<RecipeView[]>(() =>
    readCachedAiRecipes(userId).filter((r) => r.source === 'ai'),
  );
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [preferences, setPreferences] = useState<SuggestionPreferencesState>({
    meal_type: null,
    max_minutes: 35,
    skill: null,
    cuisines: [],
    high_protein: false,
  });

  // Pantry state
  const [quickAddText, setQuickAddText] = useState('');
  const [quickAdding, setQuickAdding] = useState(false);
  const [pantryNotice, setPantryNotice] = useState<string | null>(null);
  const [pantryError, setPantryError] = useState<string | null>(null);
  const [pantryCategory, setPantryCategory] = useState<'All' | CookingCategory>('All');
  const [pantrySheetOpen, setPantrySheetOpen] = useState(false);
  const [editingPantryItem, setEditingPantryItem] = useState<PantryItemView | null>(null);
  const [deletingPantryId, setDeletingPantryId] = useState<string | null>(null);
  const [pendingDeletePantryItem, setPendingDeletePantryItem] =
    useState<PantryItemView | null>(null);

  // Saved / custom recipe state
  const [customRecipeOpen, setCustomRecipeOpen] = useState(false);

  // Eating out cost inline editor
  const [editingCost, setEditingCost] = useState(false);
  const [costInput, setCostInput] = useState(
    overview.eatingOutAvgCost !== null ? String(overview.eatingOutAvgCost) : '',
  );
  const [savingCost, setSavingCost] = useState(false);

  const uncheckedShoppingCount = overview.shoppingItems.filter(
    (s) => !s.is_checked,
  ).length;

  const expiringPantryCount = overview.pantryItems.filter(
    (p) => p.expiry_status === 'expiring_soon' || p.expiry_status === 'expired',
  ).length;

  const mergedSuggestionPool = useMemo(() => {
    const byId = new Map<string, RecipeView>();
    for (const r of aiRecipes) {
      byId.set(r.id, r);
    }
    for (const r of overview.recipes) {
      if (!byId.has(r.id)) {
        byId.set(r.id, r);
      }
    }
    const all = Array.from(byId.values());
    all.sort((a, b) => b.score.score - a.score.score);
    return all;
  }, [aiRecipes, overview.recipes]);

  const filteredSuggestions = useMemo(() => {
    return mergedSuggestionPool.filter((recipe) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'under20') {
        const total = (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0);
        return total > 0 && total <= 20;
      }
      if (activeFilter === 'high_protein') {
        return recipe.protein_per_serving >= 15;
      }
      return recipe.tags.some((t) => t.toLowerCase() === activeFilter);
    });
  }, [mergedSuggestionPool, activeFilter]);

  const libraryRecommendedRecipes = useMemo(
    () =>
      filteredSuggestions
        .filter(
          (r) =>
            (r.source !== 'ai' || r.verified) &&
            r.pantry_match.pantryMatchRatio >= 0.7,
        )
        .slice(0, 6),
    [filteredSuggestions],
  );

  const aiGeneratedRecipes = useMemo(
    () =>
      filteredSuggestions
        .filter((r) => r.source === 'ai' && !r.verified)
        .slice(0, 6),
    [filteredSuggestions],
  );

  const otherLibraryRecipes = useMemo(
    () =>
      filteredSuggestions
        .filter(
          (r) =>
            (r.source !== 'ai' || r.verified) &&
            r.pantry_match.pantryMatchRatio < 0.7,
        )
        .slice(0, 8),
    [filteredSuggestions],
  );

  const savedRecipes = useMemo(
    () =>
      overview.recipes.filter(
        (r) => r.is_favorite || r.user_id === userId,
      ),
    [overview.recipes, userId],
  );

  const filteredPantryItems = useMemo(() => {
    const list =
      pantryCategory === 'All'
        ? overview.pantryItems
        : overview.pantryItems.filter((p) => p.category === pantryCategory);

    return [...list].sort((a, b) => {
      const rank = (s: PantryItemView['expiry_status']) =>
        s === 'expired' ? 0 : s === 'expiring_soon' ? 1 : s === 'fresh' ? 2 : 3;
      const rDiff = rank(a.expiry_status) - rank(b.expiry_status);
      if (rDiff !== 0) return rDiff;
      return Number(a.is_staple) - Number(b.is_staple);
    });
  }, [overview.pantryItems, pantryCategory]);

  async function handleRunSuggestions(
    nextPrefs: SuggestionPreferencesState = preferences,
    mode: 'auto' | 'ai_more' | 'fallback' = 'auto',
    refresh = false,
  ) {
    setPreferences(nextPrefs);
    setSuggestLoading(true);
    setAiNotice(null);

    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isOffline) {
      setSuggestLoading(false);
      setAiNotice(
        'Offline right now — showing best matches from our recipe library.',
      );
      return;
    }

    try {
      const mealFromChip =
        activeFilter === 'breakfast' ||
        activeFilter === 'lunch' ||
        activeFilter === 'dinner' ||
        activeFilter === 'snack'
          ? activeFilter
          : null;

      const result = await requestRecipeSuggestions({
        meal_type: nextPrefs.meal_type ?? mealFromChip,
        max_minutes:
          activeFilter === 'under20'
            ? Math.min(20, nextPrefs.max_minutes)
            : nextPrefs.max_minutes,
        skill: nextPrefs.skill,
        cuisines: nextPrefs.cuisines,
        high_protein: nextPrefs.high_protein || activeFilter === 'high_protein',
        mode,
        refresh,
        avoid_titles: refresh ? aiRecipes.map((r) => r.title) : [],
      });

      const returnedAi = (result.ai_generated ??
        result.recipes.filter((r) => r.source === 'ai')) as RecipeView[];
      if (returnedAi.length > 0) {
        saveCachedAiRecipes(userId, returnedAi);
        setAiRecipes((prev) => {
          const byId = new Map<string, RecipeView>();
          for (const item of returnedAi) byId.set(item.id, item);
          for (const item of prev) {
            if (!byId.has(item.id)) byId.set(item.id, item);
          }
          return Array.from(byId.values());
        });
        void queryClient.invalidateQueries({ queryKey });
      }

      if (result.ai_message) {
        setAiNotice(result.ai_message);
      } else if (mode === 'fallback') {
        setAiNotice('Ranked using your pantry and recipe library (0 AI calls).');
      } else if (result.ai_status === 'library_matched') {
        setAiNotice(
          `Matched ${result.library_recommended.length} recipes from our library (70%+ pantry match).`,
        );
      } else {
        setAiNotice(
          `Curated ${returnedAi.length} AI recipes and submitted them for recipe library review.`,
        );
      }
    } catch (err) {
      setAiNotice(
        err instanceof Error
          ? err.message
          : 'Could not reach AI kitchen — showing curated recipes.',
      );
    } finally {
      setSuggestLoading(false);
    }
  }

  async function handleQuickAddPantry(e: FormEvent) {
    e.preventDefault();
    setPantryError(null);
    setPantryNotice(null);

    const parsed = pantryQuickAddSchema.safeParse({ text: quickAddText });
    if (!parsed.success) {
      setPantryError(parsed.error.issues[0]?.message ?? 'Enter ingredients to add.');
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setPantryError('Quick text parsing needs network — tap "+ Add" for manual offline entry.');
      return;
    }

    setQuickAdding(true);
    try {
      const res = await addPantryItemsFromQuickText(userId, parsed.data.text);
      setQuickAddText('');
      setPantryNotice(
        `Added ${res.addedCount} ${res.addedCount === 1 ? 'ingredient' : 'ingredients'} to your pantry.`,
      );
      await queryClient.invalidateQueries({ queryKey });
    } catch (err) {
      setPantryError(
        err instanceof Error ? err.message : 'Unable to parse pantry items.',
      );
    } finally {
      setQuickAdding(false);
    }
  }

  async function handleSavePantryItem(payload: {
    id?: string;
    food_id: string | null;
    name: string;
    quantity: number | null;
    unit: string;
    grams: number | null;
    category: CookingCategory;
    expires_on: string | null;
    is_staple: boolean;
  }) {
    await upsertPantryItemWithOffline(userId, payload);
    setPantryNotice(payload.id ? 'Updated ingredient.' : 'Added to pantry.');
    await queryClient.invalidateQueries({ queryKey });
  }

  async function handleDeletePantryItem(itemId: string) {
    setDeletingPantryId(itemId);
    try {
      await deletePantryItemWithOffline(userId, itemId);
      setPantryNotice('Removed from pantry.');
      await queryClient.invalidateQueries({ queryKey });
    } finally {
      setDeletingPantryId(null);
    }
  }

  async function handleCreateCustomRecipe(input: {
    title: string;
    description: string | null;
    cuisine: string | null;
    servings: number;
    prep_min: number;
    cook_min: number;
    difficulty: 'easy' | 'medium' | 'hard';
    ingredientsText: string;
    stepsText: string;
  }) {
    await createCustomRecipe(userId, input);
    await queryClient.invalidateQueries({ queryKey });
  }

  async function handleSaveAvgCost(e: FormEvent) {
    e.preventDefault();
    const numeric = costInput.trim() === '' ? null : Number(costInput);
    const parsed = eatingOutCostSchema.safeParse({ cost: numeric });
    if (!parsed.success) return;

    setSavingCost(true);
    try {
      await updateEatingOutAvgCost(userId, parsed.data.cost);
      setEditingCost(false);
      await queryClient.invalidateQueries({ queryKey });
    } finally {
      setSavingCost(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Row with Shopping Cart Shortcut */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">Kitchen</h2>
          <p className="text-xs text-muted-foreground">
            {overview.pantryItems.length} pantry{' '}
            {overview.pantryItems.length === 1 ? 'item' : 'items'}
            {expiringPantryCount > 0
              ? ` · ${expiringPantryCount} expiring soon`
              : ''}
          </p>
        </div>

        <Link
          href="/cook/shopping"
          aria-label={`Shopping list with ${uncheckedShoppingCount} items`}
          className="relative flex h-11 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground shadow-xs hover:bg-muted active:scale-95"
        >
          <ShoppingCart className="h-4 w-4 text-brand-text" />
          <span>List</span>
          {uncheckedShoppingCount > 0 ? (
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-emerald px-1.5 text-[11px] font-bold text-[#043927]">
              {uncheckedShoppingCount}
            </span>
          ) : null}
        </Link>
      </div>

      {/* 3-Way Segmented Control */}
      <div className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
        {(
          [
            { id: 'suggestions', label: 'Suggestions' },
            { id: 'pantry', label: 'Pantry' },
            { id: 'saved', label: 'Saved' },
          ] as const
        ).map((tab) => {
          const active = segment === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSegment(tab.id)}
              className={cn(
                'min-h-[40px] rounded-full text-xs font-semibold transition-all active:scale-95',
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

      {/* ============================================================= */}
      {/* TAB 1: SUGGESTIONS                                            */}
      {/* ============================================================= */}
      {segment === 'suggestions' ? (
        <div className="space-y-5">
          {/* Hero Card */}
          <div className="rounded-[22px] bg-gradient-to-br from-emerald via-emerald to-emerald-deep p-5 text-[#043927] shadow-md">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-xl font-bold tracking-tight text-white">
                  What can I cook?
                </h3>
                <p className="text-xs font-medium text-white/90">
                  {overview.pantryItems.length > 0
                    ? `Using ${overview.pantryItems.length} pantry ingredients${
                        !hideCalories && overview.remainingKcal !== null
                          ? ` · ${overview.remainingKcal} kcal left today`
                          : ''
                      }`
                    : 'Add pantry items or explore curated macro-verified recipes'}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
                <Sparkles className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                disabled={suggestLoading}
                onClick={() => void handleRunSuggestions(preferences, 'auto', aiRecipes.length > 0)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-xs font-bold text-[#047857] shadow-xs transition-all hover:bg-white/95 active:scale-95 disabled:opacity-70"
              >
                {suggestLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {suggestLoading
                    ? 'Thinking...'
                    : aiRecipes.length > 0
                      ? 'Refresh ideas'
                      : 'Suggest recipes'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPrefsOpen(true)}
                aria-label="Customize recipe preferences"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-white/20 px-4 text-xs font-semibold text-white hover:bg-white/30 active:scale-95"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Filters</span>
              </button>
            </div>
          </div>

          {aiNotice ? (
            <div
              role="status"
              className="rounded-[16px] border border-emerald/25 bg-primary-soft px-3.5 py-2.5 text-xs font-medium text-brand-text"
            >
              {aiNotice}
            </div>
          ) : null}

          {/* Filter Chips */}
          <div className="-mx-4 px-4 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-2 pb-1">
              {FILTER_CHIPS.map((chip) => {
                const active = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={cn(
                      'min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition-all active:scale-95',
                      active
                        ? 'bg-emerald text-[#043927]'
                        : 'border border-border bg-card text-muted-foreground hover:bg-muted',
                    )}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Separated Recipe Sections: Library Recommended (70%+) -> AI Curated -> Other Library */}
          {libraryRecommendedRecipes.length === 0 &&
          aiGeneratedRecipes.length === 0 &&
          otherLibraryRecipes.length === 0 ? (
            <Card className="p-5 text-center space-y-2.5">
              <p className="text-sm font-bold text-foreground">
                No recipes match that filter
              </p>
              <p className="text-xs text-muted-foreground">
                Try switching back to &ldquo;All&rdquo; or tapping &ldquo;Suggest recipes&rdquo; for AI ideas.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setActiveFilter('all')}
                className="rounded-full"
              >
                Show all recipes
              </Button>
            </Card>
          ) : (
            <div className="space-y-6">
              {/* Section 1: Recommended from Library (70%+ pantry match) */}
              <section aria-label="Recommended from recipe library" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-foreground">
                      Recommended from library
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      70%+ pantry match from our verified recipe library
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-text">
                    {libraryRecommendedRecipes.length} matched
                  </span>
                </div>

                {libraryRecommendedRecipes.length === 0 ? (
                  <Card className="p-4 space-y-2.5">
                    <p className="text-xs text-muted-foreground">
                      No library recipe reached 70% pantry match yet. Add more ingredients or let AI curate custom recipes from what you have.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      disabled={suggestLoading}
                      onClick={() => void handleRunSuggestions(preferences, 'ai_more', true)}
                      className="h-9 rounded-full text-xs font-semibold"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Curate recipes with AI
                    </Button>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {libraryRecommendedRecipes.map((recipe) => (
                      <RecipeSuggestionCard
                        key={recipe.id}
                        recipe={recipe}
                        hideCalories={hideCalories}
                        onSelect={(r) => saveCachedAiRecipes(userId, [r])}
                      />
                    ))}

                    <Button
                      type="button"
                      variant="secondary"
                      disabled={suggestLoading}
                      onClick={() => void handleRunSuggestions(preferences, 'ai_more', true)}
                      className="h-11 w-full rounded-full text-xs font-semibold"
                    >
                      {suggestLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4 text-macro-protein" />
                      )}
                      Want more ideas? Curate new recipes with AI
                    </Button>
                  </div>
                )}
              </section>

              {/* Section 2: AI-Generated Recipes (submitted for library review) */}
              {aiGeneratedRecipes.length > 0 ? (
                <section aria-label="AI-generated recipes" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">
                        AI-curated for your pantry
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        New ideas from Gemini · submitted for recipe library review
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-macro-protein/15 px-2.5 py-0.5 text-[11px] font-semibold text-macro-protein">
                      AI generated
                    </span>
                  </div>

                  <div className="space-y-3">
                    {aiGeneratedRecipes.map((recipe) => (
                      <RecipeSuggestionCard
                        key={recipe.id}
                        recipe={recipe}
                        hideCalories={hideCalories}
                        onSelect={(r) => saveCachedAiRecipes(userId, [r])}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Section 3: Other Library Recipes (< 70% pantry match) */}
              {otherLibraryRecipes.length > 0 ? (
                <section aria-label="More from recipe library" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">
                        More from recipe library
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Other library recipes (missing a few ingredients)
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      Others
                    </span>
                  </div>

                  <div className="space-y-3">
                    {otherLibraryRecipes.map((recipe) => (
                      <RecipeSuggestionCard
                        key={recipe.id}
                        recipe={recipe}
                        hideCalories={hideCalories}
                        onSelect={(r) => saveCachedAiRecipes(userId, [r])}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          )}

          {/* Home-Cooking Stats Card */}
          <Card className="p-4 space-y-3 bg-gradient-to-br from-amber-500/10 via-card to-card">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {overview.homeCookingStats.cookingStreakDays > 0
                      ? `${overview.homeCookingStats.cookingStreakDays} ${
                          overview.homeCookingStats.cookingStreakDays === 1
                            ? 'day'
                            : 'days'
                        } cooking at home`
                      : 'Home cooking momentum'}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {overview.homeCookingStats.totalMeals > 0
                      ? `${overview.homeCookingStats.homeCookedRatioPct}% home-cooked (${overview.homeCookingStats.homeCookedMeals} of ${overview.homeCookingStats.totalMeals} meals)`
                      : 'Log a recipe or toggle Home-cooked on your diary to build your streak.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-[14px] border border-border/60 bg-background/70 px-3 py-2.5 text-xs">
              {overview.homeCookingStats.estimatedMoneySaved !== null ? (
                <div>
                  <span className="text-muted-foreground">Est. saved this month: </span>
                  <span className="font-bold text-brand-text">
                    {overview.homeCookingStats.estimatedMoneySaved.toLocaleString()}
                  </span>
                  <span className="text-muted-foreground">
                    {' '}
                    ({overview.homeCookingStats.homeCookedThisMonth} meals)
                  </span>
                </div>
              ) : (
                <span className="text-muted-foreground">
                  Optional: set avg eating-out meal cost to estimate savings
                </span>
              )}

              <button
                type="button"
                onClick={() => setEditingCost((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-text hover:underline"
              >
                <Pencil className="h-3 w-3" />
                {overview.eatingOutAvgCost ? 'Edit' : 'Set'}
              </button>
            </div>

            {editingCost ? (
              <form
                onSubmit={handleSaveAvgCost}
                className="flex items-center gap-2 pt-1"
              >
                <Input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Avg eating-out meal cost"
                  value={costInput}
                  onChange={(e) => setCostInput(e.target.value)}
                  className="h-10 flex-1"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingCost}
                  className="h-10 rounded-full px-4"
                >
                  Save
                </Button>
              </form>
            ) : null}
          </Card>
        </div>
      ) : null}

      {/* ============================================================= */}
      {/* TAB 2: PANTRY                                                 */}
      {/* ============================================================= */}
      {segment === 'pantry' ? (
        <div className="space-y-4">
          {/* Quick Add Bar (Food Engine) */}
          <form
            onSubmit={handleQuickAddPantry}
            className="flex items-center gap-2 rounded-[18px] border border-border bg-card p-1.5 pl-3.5 ambient-card"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-brand-text" />
            <Input
              value={quickAddText}
              onChange={(e) => setQuickAddText(e.target.value)}
              placeholder="2 onions, 500g chicken, 1L milk"
              className="h-10 border-0 bg-transparent px-0 focus-visible:ring-0"
            />
            <Button
              type="submit"
              disabled={quickAdding || !quickAddText.trim()}
              size="sm"
              className="h-10 shrink-0 rounded-full px-4"
            >
              {quickAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
            </Button>
          </form>

          <div className="flex items-center justify-between gap-2">
            <div className="-mx-1 flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar px-1">
              {(['All', ...COOKING_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPantryCategory(cat)}
                  className={cn(
                    'min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-all',
                    pantryCategory === cat
                      ? 'bg-emerald text-[#043927]'
                      : 'border border-border bg-card text-muted-foreground hover:bg-muted',
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditingPantryItem(null);
                setPantrySheetOpen(true);
              }}
              className="h-9 shrink-0 rounded-full px-3"
            >
              <Plus className="h-4 w-4" />
              Manual
            </Button>
          </div>

          {pantryError ? (
            <div
              role="alert"
              className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
            >
              {pantryError}
            </div>
          ) : null}

          {pantryNotice ? (
            <div
              role="status"
              className="rounded-[14px] border border-emerald/30 bg-primary-soft px-3.5 py-2.5 text-xs font-semibold text-brand-text"
            >
              {pantryNotice}
            </div>
          ) : null}

          {expiringPantryCount > 0 ? (
            <div className="flex items-center gap-2.5 rounded-[16px] border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {expiringPantryCount}{' '}
                {expiringPantryCount === 1 ? 'item is' : 'items are'} expiring soon or expired — recipes using them get boosted.
              </span>
            </div>
          ) : null}

          {filteredPantryItems.length === 0 ? (
            <Card className="p-6 text-center space-y-3">
              <Image
                src="/empty-states/empty-pantry.png"
                alt="Empty pantry shelf"
                width={120}
                height={120}
                className="mx-auto h-28 w-28 object-contain"
              />
              <div className="space-y-1">
                <p className="text-base font-bold text-foreground">
                  {overview.pantryItems.length === 0
                    ? 'Your pantry is empty'
                    : `No items in ${pantryCategory}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  Type items above like &ldquo;200g paneer, 2 tomatoes, 4 eggs&rdquo; or add manually.
                </p>
              </div>
            </Card>
          ) : (
            <div className="space-y-2">
              {filteredPantryItems.map((item) => {
                const daysLeft = item.expires_on
                  ? diffIsoDays(todayIso, item.expires_on)
                  : null;

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[18px] border border-border/60 bg-card p-3.5 ambient-card"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPantryItem(item);
                        setPantrySheetOpen(true);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-foreground">
                          {item.name}
                        </span>
                        {item.is_staple ? (
                          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-brand-text">
                            Staple
                          </span>
                        ) : null}
                        {item.expiry_status === 'expired' ? (
                          <span className="rounded-full bg-coral/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-coral">
                            Expired
                          </span>
                        ) : item.expiry_status === 'expiring_soon' ? (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            {daysLeft === 0
                              ? 'Expires today'
                              : `${daysLeft}d left`}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.quantity !== null ? `${item.quantity} ` : ''}
                        {item.unit}
                        {item.grams !== null && item.unit !== 'g'
                          ? ` (${Math.round(item.grams)} g)`
                          : ''}
                        {' · '}
                        {item.category}
                      </p>
                    </button>

                    <button
                      type="button"
                      aria-label={`Delete ${item.name}`}
                      disabled={deletingPantryId === item.id}
                      onClick={() => setPendingDeletePantryItem(item)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
                    >
                      {deletingPantryId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ============================================================= */}
      {/* TAB 3: SAVED                                                  */}
      {/* ============================================================= */}
      {segment === 'saved' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">
              {savedRecipes.length} saved{' '}
              {savedRecipes.length === 1 ? 'recipe' : 'recipes'}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => setCustomRecipeOpen(true)}
              className="h-10 rounded-full px-4"
            >
              <Plus className="h-4 w-4" />
              New recipe
            </Button>
          </div>

          {savedRecipes.length === 0 ? (
            <Card className="p-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-brand-text">
                <ChefHat className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-foreground">
                  No saved recipes yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Tap the heart on any suggested recipe or create your own personal favorite.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSegment('suggestions')}
                className="rounded-full"
              >
                <Utensils className="h-4 w-4" />
                Browse suggestions
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {savedRecipes.map((recipe) => (
                <RecipeSuggestionCard
                  key={recipe.id}
                  recipe={recipe}
                  hideCalories={hideCalories}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      <SuggestPreferencesSheet
        key={`${prefsOpen}-${preferences.max_minutes}-${preferences.meal_type ?? 'any'}`}
        open={prefsOpen}
        onOpenChange={setPrefsOpen}
        value={preferences}
        loading={suggestLoading}
        onApply={(next, mode) => {
          void handleRunSuggestions(next, mode, true);
        }}
      />

      <PantryItemSheet
        key={editingPantryItem?.id ?? (pantrySheetOpen ? 'new-pantry' : 'closed-pantry')}
        open={pantrySheetOpen}
        onOpenChange={setPantrySheetOpen}
        item={editingPantryItem}
        onSave={handleSavePantryItem}
        onDelete={handleDeletePantryItem}
      />

      <CustomRecipeSheet
        open={customRecipeOpen}
        onOpenChange={setCustomRecipeOpen}
        onCreate={handleCreateCustomRecipe}
      />

      <ConfirmDialog
        open={Boolean(pendingDeletePantryItem)}
        title={`Remove "${pendingDeletePantryItem?.name ?? 'item'}"?`}
        description="This removes the ingredient from your pantry."
        confirmLabel="Remove"
        loadingLabel="Removing..."
        loading={Boolean(deletingPantryId)}
        onConfirm={async () => {
          if (!pendingDeletePantryItem) return;
          const id = pendingDeletePantryItem.id;
          setPendingDeletePantryItem(null);
          await handleDeletePantryItem(id);
        }}
        onClose={() => setPendingDeletePantryItem(null)}
      />
    </div>
  );
}
