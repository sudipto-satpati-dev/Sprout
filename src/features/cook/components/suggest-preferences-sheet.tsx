'use client';

import { Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

export interface SuggestionPreferencesState {
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack' | null;
  max_minutes: number;
  skill: 'easy' | 'medium' | 'hard' | null;
  cuisines: string[];
  high_protein: boolean;
}

interface SuggestPreferencesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: SuggestionPreferencesState;
  onApply: (
    next: SuggestionPreferencesState,
    mode: 'auto' | 'ai_more' | 'fallback',
  ) => void;
  loading: boolean;
}

const MEAL_OPTIONS: {
  id: 'breakfast' | 'lunch' | 'dinner' | 'snack' | null;
  label: string;
}[] = [
  { id: null, label: 'Any' },
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];

const SKILL_OPTIONS: { id: 'easy' | 'medium' | 'hard' | null; label: string }[] = [
  { id: null, label: 'Any' },
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Chef' },
];

const CUISINE_OPTIONS = ['Indian', 'Mediterranean', 'Asian', 'Continental'];

export function SuggestPreferencesSheet({
  open,
  onOpenChange,
  value,
  onApply,
  loading,
}: SuggestPreferencesSheetProps) {
  const [draft, setDraft] = useState<SuggestionPreferencesState>(value);

  if (!open) return null;

  function toggleCuisine(cuisine: string) {
    setDraft((prev) => {
      const exists = prev.cuisines.includes(cuisine);
      return {
        ...prev,
        cuisines: exists
          ? prev.cuisines.filter((c) => c !== cuisine)
          : [...prev.cuisines, cuisine],
      };
    });
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Customize recipe suggestions"
      onClose={() => onOpenChange(false)}
    >
      <div className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-5 max-h-[88dvh] overflow-y-auto safe-bottom">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Customize suggestions</h2>
            <p className="text-xs text-muted-foreground">
              Tailor recipes to your time, meal slot, and cravings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close customize sheet"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Meal Type */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Meal type
          </label>
          <div className="flex flex-wrap gap-2">
            {MEAL_OPTIONS.map((opt) => {
              const active = draft.meal_type === opt.id;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, meal_type: opt.id }))}
                  className={cn(
                    'min-h-[40px] rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95',
                    active
                      ? 'bg-emerald text-[#043927]'
                      : 'border border-border bg-background text-muted-foreground hover:bg-muted',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Max cooking time */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="max-cook-minutes"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Max total time
            </label>
            <span className="text-sm font-bold text-brand-text">
              {draft.max_minutes} min
            </span>
          </div>
          <input
            id="max-cook-minutes"
            type="range"
            min={10}
            max={60}
            step={5}
            value={draft.max_minutes}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                max_minutes: Number(e.target.value),
              }))
            }
            className="w-full accent-emerald cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>10 min</span>
            <span>30 min</span>
            <span>60 min</span>
          </div>
        </div>

        {/* Skill level */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Difficulty
          </label>
          <div className="grid grid-cols-4 gap-2">
            {SKILL_OPTIONS.map((opt) => {
              const active = draft.skill === opt.id;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, skill: opt.id }))}
                  className={cn(
                    'min-h-[40px] rounded-full text-xs font-semibold transition-all active:scale-95',
                    active
                      ? 'bg-emerald text-[#043927]'
                      : 'border border-border bg-background text-muted-foreground hover:bg-muted',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cuisines */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Cuisines (optional)
          </label>
          <div className="flex flex-wrap gap-2">
            {CUISINE_OPTIONS.map((cuisine) => {
              const active = draft.cuisines.includes(cuisine);
              return (
                <button
                  key={cuisine}
                  type="button"
                  onClick={() => toggleCuisine(cuisine)}
                  className={cn(
                    'min-h-[40px] rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95',
                    active
                      ? 'bg-emerald text-[#043927]'
                      : 'border border-border bg-background text-muted-foreground hover:bg-muted',
                  )}
                >
                  {cuisine}
                </button>
              );
            })}
          </div>
        </div>

        {/* High protein toggle */}
        <div className="flex items-center justify-between rounded-[16px] border border-border/70 bg-background px-3.5 py-3">
          <div>
            <p className="text-sm font-semibold text-foreground">High-protein focus</p>
            <p className="text-xs text-muted-foreground">
              Prioritize recipes with 15g+ protein per serving
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.high_protein}
            onClick={() =>
              setDraft((prev) => ({ ...prev, high_protein: !prev.high_protein }))
            }
            className={cn(
              'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
              draft.high_protein ? 'bg-emerald' : 'bg-muted',
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                draft.high_protein ? 'translate-x-6' : 'translate-x-1',
              )}
            />
          </button>
        </div>

        <div className="space-y-2 pt-1">
          <Button
            type="button"
            disabled={loading}
            onClick={() => {
              onOpenChange(false);
              onApply(draft, 'auto');
            }}
            className="h-12 w-full rounded-full text-sm font-semibold"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Finding recipes...' : 'Match library (AI if needed)'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={() => {
              onOpenChange(false);
              onApply(draft, 'ai_more');
            }}
            className="h-11 w-full rounded-full text-sm font-semibold"
          >
            Curate new recipes with AI
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={loading}
            onClick={() => {
              onOpenChange(false);
              onApply(draft, 'fallback');
            }}
            className="h-10 w-full rounded-full text-xs font-semibold text-muted-foreground"
          >
            Library &amp; saved only (0 AI calls)
          </Button>
        </div>
      </div>
    </BottomSheetBackdrop>
  );
}
