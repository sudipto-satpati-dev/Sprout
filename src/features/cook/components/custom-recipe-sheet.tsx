'use client';

import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { customRecipeFormSchema } from '@/features/cook/schemas';

interface CustomRecipeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: {
    title: string;
    description: string | null;
    cuisine: string | null;
    servings: number;
    prep_min: number;
    cook_min: number;
    difficulty: 'easy' | 'medium' | 'hard';
    ingredientsText: string;
    stepsText: string;
  }) => Promise<void>;
}

export function CustomRecipeSheet({
  open,
  onOpenChange,
  onCreate,
}: CustomRecipeSheetProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cuisine, setCuisine] = useState('Indian');
  const [servings, setServings] = useState('2');
  const [prepMin, setPrepMin] = useState('10');
  const [cookMin, setCookMin] = useState('15');
  const [ingredientsText, setIngredientsText] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = customRecipeFormSchema.safeParse({
      title,
      description: description.trim() || null,
      cuisine: cuisine.trim() || null,
      servings: Number(servings) || 2,
      prep_min: Number(prepMin) || 0,
      cook_min: Number(cookMin) || 0,
      difficulty: 'easy',
      ingredientsText,
      stepsText,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check recipe fields.');
      return;
    }

    setSaving(true);
    try {
      await onCreate(parsed.data);
      setTitle('');
      setDescription('');
      setIngredientsText('');
      setStepsText('');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save recipe.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel="Create custom recipe"
      onClose={() => onOpenChange(false)}
    >
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground">New personal recipe</h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
          >
            {error}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="recipe-title" className="text-xs font-semibold text-foreground">
            Title
          </label>
          <Input
            id="recipe-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. High-protein paneer wrap"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <label
              htmlFor="recipe-servings"
              className="text-xs font-semibold text-foreground"
            >
              Servings
            </label>
            <Input
              id="recipe-servings"
              type="number"
              min="1"
              max="24"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="recipe-prep"
              className="text-xs font-semibold text-foreground"
            >
              Prep (m)
            </label>
            <Input
              id="recipe-prep"
              type="number"
              min="0"
              value={prepMin}
              onChange={(e) => setPrepMin(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="recipe-cook"
              className="text-xs font-semibold text-foreground"
            >
              Cook (m)
            </label>
            <Input
              id="recipe-cook"
              type="number"
              min="0"
              value={cookMin}
              onChange={(e) => setCookMin(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="recipe-cuisine"
            className="text-xs font-semibold text-foreground"
          >
            Cuisine
          </label>
          <Input
            id="recipe-cuisine"
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            placeholder="e.g. Indian, Mediterranean"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="recipe-ingredients"
            className="text-xs font-semibold text-foreground"
          >
            Ingredients (resolved via food DB)
          </label>
          <textarea
            id="recipe-ingredients"
            rows={3}
            value={ingredientsText}
            onChange={(e) => setIngredientsText(e.target.value)}
            placeholder="200g paneer, 2 whole wheat rotis, 1 onion, 1 tbsp olive oil"
            className="w-full rounded-[14px] border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="recipe-steps" className="text-xs font-semibold text-foreground">
            Steps (one per line)
          </label>
          <textarea
            id="recipe-steps"
            rows={3}
            value={stepsText}
            onChange={(e) => setStepsText(e.target.value)}
            placeholder="Sauté onions and paneer for 5 minutes.&#10;Roll into warm rotis and serve."
            className="w-full rounded-[14px] border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <Button
          type="submit"
          disabled={saving}
          className="h-12 w-full rounded-full text-sm font-semibold"
        >
          {saving ? 'Calculating macros & saving...' : 'Save recipe'}
        </Button>
      </form>
    </BottomSheetBackdrop>
  );
}
