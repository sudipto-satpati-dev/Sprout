'use client';

import { BadgeCheck, ChevronRight, Heart, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import type { FoodSummary } from '@/features/food/summary';
import { computeMacrosForGrams } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface FoodRowCardProps {
  food: FoodSummary;
  isFavorite: boolean;
  hideCalories: boolean;
  onToggleFavorite: (foodId: string, nextFavorite: boolean) => void;
  onInspect?: (food: FoodSummary) => void;
}

export function FoodRowCard({
  food,
  isFavorite,
  hideCalories,
  onToggleFavorite,
  onInspect,
}: FoodRowCardProps) {
  const servingMacros = computeMacrosForGrams(food, food.default_serving_g);
  const subtitleParts = [food.brand, food.cuisine].filter(Boolean);
  const unitPer100 = food.is_liquid ? '100 ml' : '100 g';

  return (
    <div className="flex items-center justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-muted/35">
      <Link
        href={`/food/${food.id}`}
        onClick={() => onInspect?.(food)}
        className="min-w-0 flex-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
      >
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold text-foreground">
            {food.name}
          </span>
          {food.verified ? (
            <BadgeCheck
              aria-label="Verified database food"
              className="h-4 w-4 shrink-0 text-emerald"
              strokeWidth={2.2}
            />
          ) : food.source === 'ai' ? (
            <Badge variant="amber" className="shrink-0 px-2 py-0 text-[10px]">
              <Sparkles className="h-2.5 w-2.5" />
              AI estimate
            </Badge>
          ) : food.source === 'user' ? (
            <Badge variant="outline" className="shrink-0 px-2 py-0 text-[10px]">
              Custom
            </Badge>
          ) : null}
        </div>

        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {subtitleParts.length > 0 ? subtitleParts.join(' · ') : 'Database staple'} ·{' '}
          {food.default_serving_label}
        </p>

        {hideCalories ? (
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            Per {unitPer100}: P {food.protein_100}g · C {food.carbs_100}g · F{' '}
            {food.fat_100}g
          </p>
        ) : (
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            <span className="font-semibold text-foreground">
              {Math.round(servingMacros.kcal)} kcal
            </span>{' '}
            per serving · {Math.round(food.kcal_100)} kcal / {unitPer100}
          </p>
        )}
      </Link>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => onToggleFavorite(food.id, !isFavorite)}
          aria-label={
            isFavorite
              ? `Remove ${food.name} from favorites`
              : `Add ${food.name} to favorites`
          }
          aria-pressed={isFavorite}
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-full transition-all active:scale-95',
            isFavorite
              ? 'bg-coral/15 text-coral'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Heart
            className="h-[18px] w-[18px]"
            strokeWidth={1.9}
            fill={isFavorite ? 'currentColor' : 'none'}
          />
        </button>

        <Link
          href={`/food/${food.id}`}
          onClick={() => onInspect?.(food)}
          aria-label={`View ${food.name} details`}
          className="flex h-11 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </Link>
      </div>
    </div>
  );
}
