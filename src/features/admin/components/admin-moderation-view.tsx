'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GitMerge,
  Loader2,
  Search,
  Sprout,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  checkMacroCalorieAlignment,
  computeAtwaterKcal,
  type AdminModerationAction,
} from '@/features/admin/schemas';
import { cn } from '@/lib/utils/cn';

export interface AdminModerationFoodRow {
  id: string;
  name: string;
  brand: string | null;
  cuisine: string | null;
  kcal_100: number;
  protein_100: number;
  carbs_100: number;
  fat_100: number;
  fiber_100: number;
  is_liquid: boolean;
  default_serving_g: number;
  default_serving_label: string;
  source: string;
  verified: boolean;
  confidence: number | null;
  created_at: string;
  usage_count: number;
  open_report_count: number;
}

export interface AdminPendingRecipeRow {
  id: string;
  title: string;
  cuisine: string | null;
  diet: string | null;
  kcal_per_serving: number | null;
  source: string;
  created_at: string;
}

export interface AdminMergeTargetOption {
  id: string;
  name: string;
  kcal_100: number;
}

interface AdminModerationViewProps {
  initialFoods: AdminModerationFoodRow[];
  initialRecipes: AdminPendingRecipeRow[];
  initialMergeTargets: AdminMergeTargetOption[];
}

type ConfidenceFilter = 'all' | 'high' | 'medium' | 'low';

function getConfidenceTier(conf: number | null): 'high' | 'medium' | 'low' {
  if (conf === null) return 'medium';
  if (conf >= 0.75) return 'high';
  if (conf >= 0.55) return 'medium';
  return 'low';
}

export function AdminModerationView({
  initialFoods,
  initialRecipes,
  initialMergeTargets,
}: AdminModerationViewProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'foods' | 'recipes'>('foods');
  const [searchQuery, setSearchQuery] = useState('');
  const [confidenceFilter, setConfidenceFilter] = useState<ConfidenceFilter>('all');
  const [minUsage, setMinUsage] = useState<number>(0);
  const [cuisineFilter, setCuisineFilter] = useState<string>('all');
  const [mergeSearch, setMergeSearch] = useState('');
  const [selectedMergeTargetId, setSelectedMergeTargetId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-moderation', mergeSearch],
    queryFn: async () => {
      const qs =
        mergeSearch.trim().length >= 2
          ? `?merge_q=${encodeURIComponent(mergeSearch.trim())}`
          : '';
      const res = await fetch(`/api/admin/foods${qs}`);
      if (!res.ok) throw new Error('Could not load moderation queue.');
      return (await res.json()) as {
        foods: AdminModerationFoodRow[];
        recipes: AdminPendingRecipeRow[];
        mergeTargets: AdminMergeTargetOption[];
      };
    },
    initialData:
      mergeSearch === ''
        ? {
            foods: initialFoods,
            recipes: initialRecipes,
            mergeTargets: initialMergeTargets,
          }
        : undefined,
    staleTime: 15_000,
  });

  const foods = useMemo(() => data?.foods ?? [], [data]);
  const recipes = useMemo(() => data?.recipes ?? [], [data]);
  const mergeTargets = useMemo(() => data?.mergeTargets ?? [], [data]);

  const cuisines = useMemo(() => {
    const set = new Set<string>();
    for (const f of foods) {
      if (f.cuisine?.trim()) set.add(f.cuisine.trim());
    }
    return Array.from(set).sort();
  }, [foods]);

  const filteredFoods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return foods.filter((f) => {
      if (
        q &&
        !f.name.toLowerCase().includes(q) &&
        !(f.cuisine ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (
        confidenceFilter !== 'all' &&
        getConfidenceTier(f.confidence) !== confidenceFilter
      ) {
        return false;
      }
      if (minUsage > 0 && Number(f.usage_count) < minUsage) {
        return false;
      }
      if (cuisineFilter !== 'all' && (f.cuisine ?? '') !== cuisineFilter) {
        return false;
      }
      return true;
    });
  }, [foods, searchQuery, confidenceFilter, minUsage, cuisineFilter]);

  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(
    initialFoods[0]?.id ?? null,
  );
  const selectedFood = useMemo(
    () => filteredFoods.find((f) => f.id === selectedFoodId) ?? filteredFoods[0] ?? null,
    [filteredFoods, selectedFoodId],
  );

  // Editable form state synced whenever selectedFood changes
  const [editDraft, setEditDraft] = useState<{
    id: string;
    name: string;
    cuisine: string;
    kcal: string;
    protein: string;
    carbs: string;
    fat: string;
    fiber: string;
    servingG: string;
    servingLabel: string;
  } | null>(null);

  const [pendingRejectFood, setPendingRejectFood] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [pendingRejectRecipe, setPendingRejectRecipe] = useState<{
    id: string;
    title: string;
  } | null>(null);

  const activeForm =
    editDraft && selectedFood && editDraft.id === selectedFood.id
      ? editDraft
      : selectedFood
        ? {
            id: selectedFood.id,
            name: selectedFood.name,
            cuisine: selectedFood.cuisine ?? '',
            kcal: String(Math.round(Number(selectedFood.kcal_100))),
            protein: String(Number(selectedFood.protein_100)),
            carbs: String(Number(selectedFood.carbs_100)),
            fat: String(Number(selectedFood.fat_100)),
            fiber: String(Number(selectedFood.fiber_100)),
            servingG: String(Number(selectedFood.default_serving_g)),
            servingLabel: selectedFood.default_serving_label,
          }
        : null;

  const sanity = activeForm
    ? checkMacroCalorieAlignment({
        kcal100: Number(activeForm.kcal) || 0,
        protein100: Number(activeForm.protein) || 0,
        carbs100: Number(activeForm.carbs) || 0,
        fat100: Number(activeForm.fat) || 0,
      })
    : null;

  const actionMutation = useMutation({
    mutationFn: async (payload: AdminModerationAction) => {
      const res = await fetch('/api/admin/foods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message ?? 'Moderation action failed.');
      }
      return payload;
    },
    onSuccess: (payload) => {
      setErrorMessage(null);
      setEditDraft(null);
      if (payload.action === 'verify') setStatusMessage('Food verified and published.');
      else if (payload.action === 'merge') {
        setStatusMessage('Food merged and aliases transferred.');
        setSelectedMergeTargetId('');
      } else if (payload.action === 'reject') {
        setStatusMessage('Food removed from moderation queue.');
      } else if (payload.action === 'review_recipe') {
        setStatusMessage(
          payload.decision === 'approve'
            ? 'Recipe approved for library.'
            : 'Recipe rejected.',
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-moderation'] });
    },
    onError: (err) => {
      setStatusMessage(null);
      setErrorMessage(err instanceof Error ? err.message : 'Action failed.');
    },
  });

  function updateField(patch: Partial<NonNullable<typeof activeForm>>) {
    if (!activeForm) return;
    setEditDraft({ ...activeForm, ...patch });
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/50 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/me"
              aria-label="Back to app"
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-muted"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
            </Link>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-brand-text">
                <Sprout className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <span className="font-bold text-foreground">Sprout Admin</span>
            </div>
            <span className="hidden h-5 w-px bg-border sm:inline-block" />
            <h1 className="text-base font-bold text-foreground sm:text-lg">
              Food Moderation
            </h1>
            <Badge variant="emerald">{foods.length} pending</Badge>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-muted p-1">
            <button
              type="button"
              onClick={() => setActiveTab('foods')}
              className={cn(
                'min-h-[36px] rounded-full px-3 text-xs font-semibold transition-all',
                activeTab === 'foods'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              AI Foods ({foods.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recipes')}
              className={cn(
                'min-h-[36px] rounded-full px-3 text-xs font-semibold transition-all',
                activeTab === 'recipes'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              AI Recipes ({recipes.length})
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
        {statusMessage ? (
          <div
            role="status"
            className="rounded-[14px] border border-emerald/30 bg-primary-soft px-4 py-3 text-sm font-medium text-brand-text"
          >
            {statusMessage}
          </div>
        ) : null}
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            {errorMessage}
          </div>
        ) : null}

        {activeTab === 'recipes' ? (
          <Card className="p-5">
            <h2 className="text-base font-bold text-foreground">
              Pending AI Recipe Submissions
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Approve high-quality AI recipes into the shared verified library, or reject
              them.
            </p>
            {recipes.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No pending AI recipes to review.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-border/60">
                {recipes.map((recipe) => (
                  <div
                    key={recipe.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {recipe.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          recipe.cuisine,
                          recipe.diet,
                          recipe.kcal_per_serving
                            ? `${Math.round(Number(recipe.kcal_per_serving))} kcal/serving`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          actionMutation.mutate({
                            action: 'review_recipe',
                            recipeId: recipe.id,
                            decision: 'approve',
                          })
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          setPendingRejectRecipe({
                            id: recipe.id,
                            title: recipe.title,
                          })
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ) : (
          <>
            {/* Filter Bar */}
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[260px]">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search AI-created foods..."
                    aria-label="Search AI-created foods"
                    className="pl-10"
                  />
                </div>

                <div className="flex items-center gap-1 rounded-full bg-muted p-1">
                  {(['all', 'high', 'medium', 'low'] as ConfidenceFilter[]).map(
                    (tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setConfidenceFilter(tier)}
                        className={cn(
                          'min-h-[36px] rounded-full px-3 text-xs font-semibold capitalize transition-all',
                          confidenceFilter === tier
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {tier}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by minimum usage"
                  value={minUsage}
                  onChange={(e) => setMinUsage(Number.parseInt(e.target.value, 10))}
                  className="min-h-[44px] rounded-[14px] border border-input bg-card px-3 text-xs font-semibold text-foreground"
                >
                  <option value={0}>Usage: All</option>
                  <option value={5}>5+ uses</option>
                  <option value={10}>10+ uses</option>
                  <option value={50}>50+ uses</option>
                </select>

                <select
                  aria-label="Filter by cuisine"
                  value={cuisineFilter}
                  onChange={(e) => setCuisineFilter(e.target.value)}
                  className="min-h-[44px] rounded-[14px] border border-input bg-card px-3 text-xs font-semibold text-foreground"
                >
                  <option value="all">All Cuisines</option>
                  {cuisines.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </Card>

            {/* Split Grid: Queue Table + Inspector Panel */}
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              <Card className="overflow-hidden p-0 lg:col-span-7">
                <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
                  <div>
                    <h2 className="text-base font-bold text-foreground">
                      AI-Created Foods Queue
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Select a row to verify macros, merge duplicates, or reject.
                    </p>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">
                    Showing {filteredFoods.length}
                  </span>
                </div>

                {filteredFoods.length === 0 ? (
                  <p className="px-6 py-12 text-center text-sm text-muted-foreground">
                    No foods match your current filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="bg-muted/55 text-xs font-semibold text-muted-foreground">
                          <th className="px-4 py-3">Name &amp; Cuisine</th>
                          <th className="px-3 py-3 whitespace-nowrap">kcal/100g</th>
                          <th className="px-3 py-3">P · C · F</th>
                          <th className="px-3 py-3">Confidence</th>
                          <th className="px-3 py-3">Uses</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {filteredFoods.map((food) => {
                          const tier = getConfidenceTier(food.confidence);
                          const isSelected = selectedFood?.id === food.id;
                          return (
                            <tr
                              key={food.id}
                              onClick={() => setSelectedFoodId(food.id)}
                              className={cn(
                                'cursor-pointer transition-colors hover:bg-muted/45',
                                isSelected && 'bg-primary-soft/55',
                              )}
                            >
                              <td className="px-4 py-3">
                                <p className="font-semibold text-foreground">
                                  {food.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {food.cuisine || 'General'}
                                  {food.open_report_count > 0
                                    ? ` · ${food.open_report_count} report(s)`
                                    : ''}
                                </p>
                              </td>
                              <td className="px-3 py-3 font-semibold text-foreground">
                                {Math.round(Number(food.kcal_100))}
                              </td>
                              <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">
                                {Math.round(Number(food.protein_100))} ·{' '}
                                {Math.round(Number(food.carbs_100))} ·{' '}
                                {Math.round(Number(food.fat_100))}
                              </td>
                              <td className="px-3 py-3">
                                <Badge
                                  variant={
                                    tier === 'high'
                                      ? 'emerald'
                                      : tier === 'medium'
                                        ? 'amber'
                                        : 'outline'
                                  }
                                  className="capitalize"
                                >
                                  {tier}
                                </Badge>
                              </td>
                              <td className="px-3 py-3 font-medium text-foreground">
                                {food.usage_count}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              {/* Inspector Panel */}
              <Card className="p-5 lg:sticky lg:top-20 lg:col-span-5">
                {!activeForm || !selectedFood || !sanity ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    Select a food from the queue to inspect and moderate.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-text">
                          Edit &amp; Verify
                        </span>
                        <h3 className="text-lg font-bold text-foreground">
                          {selectedFood.name}
                        </h3>
                      </div>
                      <Badge variant="amber" className="capitalize">
                        {getConfidenceTier(selectedFood.confidence)}
                      </Badge>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="admin-food-name"
                          className="mb-1 block text-xs font-medium text-muted-foreground"
                        >
                          Food Name
                        </label>
                        <Input
                          id="admin-food-name"
                          value={activeForm.name}
                          onChange={(e) => updateField({ name: e.target.value })}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="admin-food-cuisine"
                            className="mb-1 block text-xs font-medium text-muted-foreground"
                          >
                            Cuisine
                          </label>
                          <Input
                            id="admin-food-cuisine"
                            value={activeForm.cuisine}
                            onChange={(e) => updateField({ cuisine: e.target.value })}
                            placeholder="e.g. Indian"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-food-kcal"
                            className="mb-1 block text-xs font-medium text-muted-foreground"
                          >
                            kcal per 100g
                          </label>
                          <Input
                            id="admin-food-kcal"
                            type="number"
                            value={activeForm.kcal}
                            onChange={(e) => updateField({ kcal: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label
                            htmlFor="admin-food-protein"
                            className="mb-1 block text-[11px] font-medium text-muted-foreground"
                          >
                            Protein
                          </label>
                          <Input
                            id="admin-food-protein"
                            type="number"
                            value={activeForm.protein}
                            onChange={(e) => updateField({ protein: e.target.value })}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-food-carbs"
                            className="mb-1 block text-[11px] font-medium text-muted-foreground"
                          >
                            Carbs
                          </label>
                          <Input
                            id="admin-food-carbs"
                            type="number"
                            value={activeForm.carbs}
                            onChange={(e) => updateField({ carbs: e.target.value })}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-food-fat"
                            className="mb-1 block text-[11px] font-medium text-muted-foreground"
                          >
                            Fat
                          </label>
                          <Input
                            id="admin-food-fat"
                            type="number"
                            value={activeForm.fat}
                            onChange={(e) => updateField({ fat: e.target.value })}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="admin-food-fiber"
                            className="mb-1 block text-[11px] font-medium text-muted-foreground"
                          >
                            Fiber
                          </label>
                          <Input
                            id="admin-food-fiber"
                            type="number"
                            value={activeForm.fiber}
                            onChange={(e) => updateField({ fiber: e.target.value })}
                          />
                        </div>
                      </div>

                      {/* Macro Sanity Check */}
                      <div
                        className={cn(
                          'rounded-xl border p-3 text-xs',
                          sanity.aligned
                            ? 'border-emerald/30 bg-primary-soft/60 text-foreground'
                            : 'border-destructive/35 bg-destructive/10 text-foreground',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-semibold">
                            {sanity.aligned ? (
                              <CheckCircle2 className="h-4 w-4 text-brand-text" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-destructive" />
                            )}
                            <span>
                              {sanity.aligned
                                ? 'Macros & calories align'
                                : "Calories don't match macros"}
                            </span>
                          </div>
                          {!sanity.aligned ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateField({
                                  kcal: String(
                                    computeAtwaterKcal(
                                      Number(activeForm.protein) || 0,
                                      Number(activeForm.carbs) || 0,
                                      Number(activeForm.fat) || 0,
                                    ),
                                  ),
                                })
                              }
                              className="font-semibold text-brand-text hover:underline"
                            >
                              Auto-calc ({sanity.calculatedKcal})
                            </button>
                          ) : null}
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          Entered {Math.round(Number(activeForm.kcal) || 0)} kcal vs.
                          calculated {sanity.calculatedKcal} kcal (4P + 4C + 9F).
                        </p>
                      </div>

                      {/* Merge Target */}
                      <div className="space-y-2 border-t border-border/60 pt-3">
                        <label
                          htmlFor="admin-merge-search"
                          className="block text-xs font-medium text-muted-foreground"
                        >
                          Merge into existing verified food
                        </label>
                        <Input
                          id="admin-merge-search"
                          value={mergeSearch}
                          onChange={(e) => setMergeSearch(e.target.value)}
                          placeholder="Search verified foods to merge into..."
                        />
                        <select
                          aria-label="Target verified food for merge"
                          value={selectedMergeTargetId}
                          onChange={(e) => setSelectedMergeTargetId(e.target.value)}
                          className="min-h-[44px] w-full rounded-[14px] border border-input bg-card px-3 text-xs font-medium text-foreground"
                        >
                          <option value="">Choose target verified food...</option>
                          {mergeTargets
                            .filter((t) => t.id !== selectedFood.id)
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({Math.round(t.kcal_100)} kcal/100g)
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <Button
                        type="button"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          actionMutation.mutate({
                            action: 'verify',
                            foodId: selectedFood.id,
                            name: activeForm.name,
                            cuisine: activeForm.cuisine || null,
                            kcal_100: Number(activeForm.kcal) || 0,
                            protein_100: Number(activeForm.protein) || 0,
                            carbs_100: Number(activeForm.carbs) || 0,
                            fat_100: Number(activeForm.fat) || 0,
                            fiber_100: Number(activeForm.fiber) || 0,
                            default_serving_g: Number(activeForm.servingG) || 100,
                            default_serving_label: activeForm.servingLabel || '100 g',
                          })
                        }
                        className="w-full"
                      >
                        {actionMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        Verify &amp; Save
                      </Button>

                      <div className="grid grid-cols-2 gap-2.5">
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!selectedMergeTargetId || actionMutation.isPending}
                          onClick={() =>
                            actionMutation.mutate({
                              action: 'merge',
                              sourceId: selectedFood.id,
                              targetId: selectedMergeTargetId,
                            })
                          }
                        >
                          <GitMerge className="h-4 w-4" />
                          Merge
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={actionMutation.isPending}
                          onClick={() =>
                            setPendingRejectFood({
                              id: selectedFood.id,
                              name: selectedFood.name,
                            })
                          }
                          className="border-destructive/50 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(pendingRejectFood)}
        title={`Reject "${pendingRejectFood?.name ?? 'food'}"?`}
        description="This removes the unverified AI food from the moderation queue."
        confirmLabel="Reject & remove"
        loadingLabel="Removing..."
        loading={actionMutation.isPending}
        onConfirm={async () => {
          if (!pendingRejectFood) return;
          await actionMutation.mutateAsync({
            action: 'reject',
            foodId: pendingRejectFood.id,
          });
          setPendingRejectFood(null);
        }}
        onClose={() => setPendingRejectFood(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingRejectRecipe)}
        title={`Reject "${pendingRejectRecipe?.title ?? 'recipe'}"?`}
        description="This keeps the recipe out of the shared verified library."
        confirmLabel="Reject recipe"
        loadingLabel="Rejecting..."
        loading={actionMutation.isPending}
        onConfirm={async () => {
          if (!pendingRejectRecipe) return;
          await actionMutation.mutateAsync({
            action: 'review_recipe',
            recipeId: pendingRejectRecipe.id,
            decision: 'reject',
          });
          setPendingRejectRecipe(null);
        }}
        onClose={() => setPendingRejectRecipe(null)}
      />
    </div>
  );
}
