'use client';

import { Loader2, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { pantryItemFormSchema } from '@/features/cook/schemas';
import type { PantryItemView } from '@/features/cook/types';
import {
  COOKING_CATEGORIES,
  inferFoodCategory,
  type CookingCategory,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface PantryItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: PantryItemView | null;
  onSave: (payload: {
    id?: string;
    food_id: string | null;
    name: string;
    quantity: number | null;
    unit: string;
    grams: number | null;
    category: CookingCategory;
    expires_on: string | null;
    is_staple: boolean;
  }) => Promise<void>;
  onDelete?: (itemId: string) => Promise<void>;
}

const COMMON_UNITS = ['g', 'ml', 'piece', 'cup', 'tbsp', 'tsp', 'serving', 'kg', 'l'];

export function PantryItemSheet({
  open,
  onOpenChange,
  item,
  onSave,
  onDelete,
}: PantryItemSheetProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [quantity, setQuantity] = useState(
    item?.quantity !== null && item?.quantity !== undefined ? String(item.quantity) : '1',
  );
  const [unit, setUnit] = useState(item?.unit ?? 'g');
  const [grams, setGrams] = useState(
    item?.grams !== null && item?.grams !== undefined ? String(item.grams) : '',
  );
  const [category, setCategory] = useState<CookingCategory>(item?.category ?? 'Other');
  const [expiresOn, setExpiresOn] = useState(item?.expires_on ?? '');
  const [isStaple, setIsStaple] = useState(Boolean(item?.is_staple));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedQty = quantity.trim() === '' ? null : Number(quantity);
    const parsedGrams = grams.trim() === '' ? null : Number(grams);

    const validation = pantryItemFormSchema.safeParse({
      id: item?.id,
      food_id: item?.food_id ?? null,
      name,
      quantity: parsedQty,
      unit,
      grams:
        parsedGrams !== null
          ? parsedGrams
          : unit === 'g' || unit === 'ml'
            ? parsedQty
            : null,
      category,
      expires_on: expiresOn.trim() || null,
      is_staple: isStaple,
    });

    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? 'Invalid pantry item.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: item?.id,
        food_id: validation.data.food_id,
        name: validation.data.name,
        quantity: validation.data.quantity,
        unit: validation.data.unit,
        grams: validation.data.grams,
        category: validation.data.category ?? inferFoodCategory(validation.data.name),
        expires_on: validation.data.expires_on,
        is_staple: validation.data.is_staple,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pantry item.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel={item ? 'Edit pantry item' : 'Add pantry item'}
      onClose={() => onOpenChange(false)}
    >
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground">
            {item ? 'Edit ingredient' : 'Add to pantry'}
          </h2>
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
          <label htmlFor="pantry-name" className="text-xs font-semibold text-foreground">
            Ingredient name
          </label>
          <Input
            id="pantry-name"
            value={name}
            onChange={(e) => {
              const next = e.target.value;
              setName(next);
              if (!item) {
                setCategory(inferFoodCategory(next));
              }
            }}
            placeholder="e.g. Paneer, Spinach, Rolled oats"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="pantry-qty" className="text-xs font-semibold text-foreground">
              Quantity
            </label>
            <Input
              id="pantry-qty"
              type="number"
              step="any"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pantry-unit"
              className="text-xs font-semibold text-foreground"
            >
              Unit
            </label>
            <select
              id="pantry-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="h-11 w-full rounded-[14px] border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {COMMON_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="pantry-grams"
              className="text-xs font-semibold text-foreground"
            >
              Total weight (g, optional)
            </label>
            <Input
              id="pantry-grams"
              type="number"
              step="any"
              min="0"
              placeholder="e.g. 250"
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pantry-expiry"
              className="text-xs font-semibold text-foreground"
            >
              Expires on (optional)
            </label>
            <Input
              id="pantry-expiry"
              type="date"
              value={expiresOn}
              onChange={(e) => setExpiresOn(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground">Category</label>
          <div className="flex flex-wrap gap-1.5">
            {COOKING_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={cn(
                  'min-h-[34px] rounded-full px-3 text-xs font-semibold transition-all',
                  category === cat
                    ? 'bg-emerald text-[#043927]'
                    : 'border border-border bg-background text-muted-foreground hover:bg-muted',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-[16px] border border-border/70 bg-background px-3.5 py-3">
          <div>
            <p className="text-sm font-semibold text-foreground">Kitchen staple</p>
            <p className="text-xs text-muted-foreground">
              Always assumed available (e.g. salt, oil, spices)
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isStaple}
            onClick={() => setIsStaple((prev) => !prev)}
            className={cn(
              'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
              isStaple ? 'bg-emerald' : 'bg-muted',
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                isStaple ? 'translate-x-6' : 'translate-x-1',
              )}
            />
          </button>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {item && onDelete ? (
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setConfirmDeleteOpen(true)}
              aria-label="Delete pantry item"
              className="h-12 rounded-full px-4 text-destructive hover:bg-destructive/10"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </Button>
          ) : null}

          <Button
            type="submit"
            disabled={saving}
            className="h-12 flex-1 rounded-full text-sm font-semibold"
          >
            {saving ? 'Saving...' : item ? 'Save changes' : 'Add to pantry'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen && Boolean(item)}
        title={`Remove "${item?.name ?? 'item'}"?`}
        description="This removes the ingredient from your pantry."
        confirmLabel="Remove"
        loadingLabel="Removing..."
        loading={saving}
        onConfirm={async () => {
          if (!item || !onDelete) return;
          setSaving(true);
          try {
            await onDelete(item.id);
            setConfirmDeleteOpen(false);
            onOpenChange(false);
          } finally {
            setSaving(false);
          }
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </BottomSheetBackdrop>
  );
}
