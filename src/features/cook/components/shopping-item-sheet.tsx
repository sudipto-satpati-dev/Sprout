'use client';

import { Loader2, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { shoppingItemInputSchema } from '@/features/cook/schemas';
import type { ShoppingItemView } from '@/features/cook/types';
import {
  COOKING_CATEGORIES,
  inferFoodCategory,
  type CookingCategory,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface ShoppingItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ShoppingItemView | null;
  onSave: (payload: {
    id: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    category: CookingCategory;
    recipe_id: string | null;
    is_checked: boolean;
  }) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
}

const COMMON_UNITS = [
  '',
  'g',
  'kg',
  'ml',
  'l',
  'piece',
  'cup',
  'tbsp',
  'tsp',
  'bunch',
  'pack',
  'serving',
];

export function ShoppingItemSheet({
  open,
  onOpenChange,
  item,
  onSave,
  onDelete,
}: ShoppingItemSheetProps) {
  const [name, setName] = useState(item?.name ?? '');
  const [quantity, setQuantity] = useState(
    item?.quantity !== null && item?.quantity !== undefined ? String(item.quantity) : '',
  );
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [category, setCategory] = useState<CookingCategory>(item?.category ?? 'Other');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  if (!open || !item) return null;

  const activeItem = item;
  const unitOptions =
    unit && !COMMON_UNITS.includes(unit) ? [unit, ...COMMON_UNITS] : COMMON_UNITS;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedQty = quantity.trim();
    const parsedQty = trimmedQty === '' ? null : Number(trimmedQty);

    const parsed = shoppingItemInputSchema.safeParse({
      id: activeItem.id,
      name,
      quantity: parsedQty,
      unit: unit.trim() || null,
      category,
      recipe_id: activeItem.recipe_id,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check item details.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: activeItem.id,
        name: parsed.data.name,
        quantity: parsed.data.quantity,
        unit: parsed.data.unit,
        category: parsed.data.category ?? inferFoodCategory(parsed.data.name),
        recipe_id: activeItem.recipe_id,
        is_checked: activeItem.is_checked,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update item.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel={`Edit ${activeItem.name}`}
      onClose={() => onOpenChange(false)}
    >
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md rounded-t-[28px] border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto safe-bottom"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground">Edit shopping item</h2>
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
          <label
            htmlFor="shopping-edit-name"
            className="text-xs font-semibold text-foreground"
          >
            Item name
          </label>
          <Input
            id="shopping-edit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Spinach, Paneer"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="shopping-edit-qty"
              className="text-xs font-semibold text-foreground"
            >
              Quantity
            </label>
            <Input
              id="shopping-edit-qty"
              type="number"
              step="any"
              min="0"
              placeholder="e.g. 250"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="shopping-edit-unit"
              className="text-xs font-semibold text-foreground"
            >
              Unit
            </label>
            <select
              id="shopping-edit-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="h-11 w-full rounded-[14px] border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {unitOptions.map((u) => (
                <option key={u || 'none'} value={u}>
                  {u || 'None'}
                </option>
              ))}
            </select>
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

        <div className="flex items-center gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => setConfirmDeleteOpen(true)}
            aria-label="Delete shopping item"
            className="h-12 rounded-full px-4 text-destructive hover:bg-destructive/10"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </Button>

          <Button
            type="submit"
            disabled={saving}
            className="h-12 flex-1 rounded-full text-sm font-semibold"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Remove "${activeItem.name}"?`}
        description="This deletes the item from your shopping list."
        confirmLabel="Remove"
        loadingLabel="Removing..."
        loading={saving}
        onConfirm={async () => {
          setSaving(true);
          try {
            await onDelete(activeItem.id);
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
