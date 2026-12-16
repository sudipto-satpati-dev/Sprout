'use client';

import {
  AlertCircle,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Heart,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import Link from 'next/link';
import type { RecipeView } from '@/features/cook/types';
import { cn } from '@/lib/utils/cn';

const CUISINE_GRADIENTS: Record<string, string> = {
  indian: 'from-amber-500/20 via-emerald/15 to-primary-soft',
  mediterranean: 'from-sky/20 via-emerald/15 to-primary-soft',
  asian: 'from-rose-500/15 via-amber-500/15 to-primary-soft',
  continental: 'from-indigo-500/15 via-sky/15 to-primary-soft',
};

export function getRecipeGradient(cuisine: string | null | undefined): string {
  const key = cuisine?.trim().toLowerCase() ?? '';
  return CUISINE_GRADIENTS[key] ?? 'from-emerald/20 via-primary-soft to-muted';
}

interface RecipeSuggestionCardProps {
  recipe: RecipeView;
  hideCalories: boolean;
  onSelect?: (recipe: RecipeView) => void;
}

export function RecipeSuggestionCard({
  recipe,
  hideCalories,
  onSelect,
}: RecipeSuggestionCardProps) {
  const totalMin = (recipe.prep_min ?? 0) + (recipe.cook_min ?? 0);
  const { haveCount, totalCount, missing, usesExpiringItem } = recipe.pantry_match;
  const requiredMissingCount = missing.filter((m) => !m.ingredient.optional).length;
  const isFullMatch = requiredMissingCount === 0;

  return (
    <Link
      href={`/cook/recipes/${recipe.id}`}
      onClick={() => onSelect?.(recipe)}
      className="block rounded-[20px] border border-border/60 bg-card p-3.5 ambient-card transition-all duration-150 hover:border-emerald/40 active:scale-[0.99]"
    >
      <div className="flex items-center gap-3.5">
        <div
          className={cn(
            'relative flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-[16px] bg-gradient-to-br border border-border/40',
            getRecipeGradient(recipe.cuisine),
          )}
        >
          {recipe.source === 'ai' ? (
            <Sparkles className="h-6 w-6 text-brand-text" strokeWidth={1.85} />
          ) : (
            <ChefHat className="h-6 w-6 text-brand-text" strokeWidth={1.85} />
          )}
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {recipe.cuisine || 'Home'}
          </span>
          {recipe.is_favorite ? (
            <span
              aria-label="Favorited"
              className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-card border border-border shadow-xs"
            >
              <Heart className="h-3 w-3 fill-coral text-coral" />
            </span>
          ) : null}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[15px] font-bold leading-snug text-foreground line-clamp-2">
              {recipe.title}
            </h3>
            {recipe.source === 'ai' && !recipe.verified ? (
              <span className="shrink-0 rounded-full bg-macro-protein/15 px-2 py-0.5 text-[10px] font-semibold text-macro-protein">
                AI generated
              </span>
            ) : recipe.source === 'curated' || recipe.verified ? (
              <span className="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-brand-text">
                {recipe.pantry_match.pantryMatchRatio >= 0.7
                  ? `Library · ${Math.round(recipe.pantry_match.pantryMatchRatio * 100)}%`
                  : 'Library'}
              </span>
            ) : (
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                My recipe
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-muted-foreground">
            {totalMin > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {totalMin} min
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <UtensilsCrossed className="h-3.5 w-3.5" />
                No-cook
              </span>
            )}
            {!hideCalories ? (
              <>
                <span aria-hidden="true">•</span>
                <span>{Math.round(recipe.kcal_per_serving)} kcal</span>
              </>
            ) : null}
            <span aria-hidden="true">•</span>
            <span className="font-semibold text-macro-protein">
              {Math.round(recipe.protein_per_serving)}g protein
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {isFullMatch ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-text">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Have {haveCount} of {totalCount}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-3.5 w-3.5" />
                Missing {requiredMissingCount} ({haveCount}/{totalCount})
              </span>
            )}

            {usesExpiringItem ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-coral/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-coral">
                <Flame className="h-3 w-3" />
                Uses expiring
              </span>
            ) : null}

            {recipe.source === 'ai' &&
            !recipe.verified &&
            recipe.review_status === 'pending_review' ? (
              <span className="inline-flex items-center rounded-full border border-macro-protein/30 px-2 py-0.5 text-[10px] font-medium text-macro-protein">
                Pending library review
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </Link>
  );
}
