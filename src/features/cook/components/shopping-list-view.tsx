'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChefHat,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ShoppingItemSheet } from '@/features/cook/components/shopping-item-sheet';
import {
  addShoppingItemsWithOffline,
  deleteShoppingItemWithOffline,
  getShoppingListClient,
  moveCheckedShoppingToPantry,
  toggleShoppingItemWithOffline,
  updateShoppingItemWithOffline,
} from '@/features/cook/queries';
import type { ShoppingItemView } from '@/features/cook/types';
import { parseFoodSegment } from '@/lib/food-engine/parser';
import {
  COOKING_CATEGORIES,
  inferFoodCategory,
  type CookingCategory,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

interface ShoppingListViewProps {
  userId: string;
  initialItems: ShoppingItemView[];
}

export function ShoppingListView({ userId, initialItems }: ShoppingListViewProps) {
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['shopping-list', userId], [userId]);

  const { data: items = initialItems } = useQuery({
    queryKey,
    queryFn: () => getShoppingListClient(userId),
    initialData: initialItems,
    staleTime: 20_000,
  });

  const [newItemText, setNewItemText] = useState('');
  const [adding, setAdding] = useState(false);
  const [movingToPantry, setMovingToPantry] = useState(false);
  const [doneExpanded, setDoneExpanded] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItemView | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<ShoppingItemView | null>(
    null,
  );

  const unchecked = useMemo(() => items.filter((i) => !i.is_checked), [items]);
  const checked = useMemo(() => items.filter((i) => i.is_checked), [items]);

  const groupedUnchecked = useMemo(() => {
    const groups = new Map<string, ShoppingItemView[]>();
    for (const cat of COOKING_CATEGORIES) {
      groups.set(cat, []);
    }
    for (const item of unchecked) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries()).filter(([, list]) => list.length > 0);
  }, [unchecked]);

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed || adding) return;

    setAdding(true);
    setStatusMessage(null);
    try {
      const parsed = parseFoodSegment(trimmed);
      const name = parsed.phrase ? parsed.phrase : trimmed;
      const displayName = name.charAt(0).toUpperCase() + name.slice(1);
      await addShoppingItemsWithOffline(userId, [
        {
          name: displayName,
          quantity: parsed.explicitQuantity ? parsed.quantity : null,
          unit: parsed.explicitUnit ? parsed.unit : null,
          category: inferFoodCategory(displayName),
          recipe_id: null,
        },
      ]);
      setNewItemText('');
      await queryClient.invalidateQueries({ queryKey });
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to add item right now.',
      );
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(item: ShoppingItemView) {
    const nextChecked = !item.is_checked;
    queryClient.setQueryData<ShoppingItemView[]>(queryKey, (prev) =>
      (prev ?? []).map((row) =>
        row.id === item.id ? { ...row, is_checked: nextChecked } : row,
      ),
    );
    await toggleShoppingItemWithOffline(userId, item.id, nextChecked);
    void queryClient.invalidateQueries({ queryKey });
  }

  async function handleDelete(itemId: string) {
    setDeletingId(itemId);
    queryClient.setQueryData<ShoppingItemView[]>(queryKey, (prev) =>
      (prev ?? []).filter((row) => row.id !== itemId),
    );
    try {
      await deleteShoppingItemWithOffline(userId, itemId);
      void queryClient.invalidateQueries({ queryKey });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSaveEdit(payload: {
    id: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    category: CookingCategory;
    recipe_id: string | null;
    is_checked: boolean;
  }) {
    queryClient.setQueryData<ShoppingItemView[]>(queryKey, (prev) =>
      (prev ?? []).map((row) =>
        row.id === payload.id
          ? {
              ...row,
              name: payload.name,
              quantity: payload.quantity,
              unit: payload.unit,
              category: payload.category,
            }
          : row,
      ),
    );
    await updateShoppingItemWithOffline(userId, payload);
    setStatusMessage(`Updated ${payload.name}.`);
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ['cook-overview', userId] });
  }

  async function handleMoveChecked() {
    if (checked.length === 0 || movingToPantry) return;
    setMovingToPantry(true);
    setStatusMessage(null);
    try {
      const count = checked.length;
      await moveCheckedShoppingToPantry(userId, checked);
      await queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ['cook-overview', userId] });
      setStatusMessage(
        `Moved ${count} ${count === 1 ? 'item' : 'items'} to your pantry.`,
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Could not move items to pantry.',
      );
    } finally {
      setMovingToPantry(false);
    }
  }

  return (
    <div className="space-y-5 pb-24">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link
            href="/cook"
            aria-label="Back to Cook"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Shopping list
            </h2>
            <p className="text-xs text-muted-foreground">
              {unchecked.length} to buy · {checked.length} done
            </p>
          </div>
        </div>
      </div>

      {/* Add item bar */}
      <form
        onSubmit={handleAddSubmit}
        className="flex items-center gap-2 rounded-[18px] border border-border bg-card p-1.5 pl-3.5 ambient-card"
      >
        <Input
          value={newItemText}
          onChange={(e) => setNewItemText(e.target.value)}
          placeholder="Add item, e.g. 200g spinach, 2 lemons"
          className="h-10 border-0 bg-transparent px-0 focus-visible:ring-0"
        />
        <Button
          type="submit"
          disabled={adding || !newItemText.trim()}
          size="sm"
          className="h-10 shrink-0 rounded-full px-4"
        >
          {adding ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          {adding ? 'Adding...' : 'Add'}
        </Button>
      </form>

      {statusMessage ? (
        <div
          role="status"
          className="rounded-[16px] border border-emerald/30 bg-primary-soft px-4 py-2.5 text-xs font-semibold text-brand-text"
        >
          {statusMessage}
        </div>
      ) : null}

      {items.length === 0 ? (
        <Card className="p-6 text-center space-y-2.5">
          <Image
            src="/empty-states/empty-pantry.png"
            alt="Empty shopping list"
            width={112}
            height={112}
            className="mx-auto h-24 w-24 object-contain"
          />
          <p className="text-base font-bold text-foreground">
            Your shopping list is empty
          </p>
          <p className="text-xs text-muted-foreground">
            Add groceries above or tap &ldquo;Add to list&rdquo; on any missing recipe
            ingredient.
          </p>
        </Card>
      ) : null}

      {/* Grouped Unchecked Items */}
      {groupedUnchecked.map(([category, groupItems]) => (
        <section key={category} className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-bold text-foreground">{category}</h3>
            <span className="text-xs text-muted-foreground">
              {groupItems.length} {groupItems.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          <div className="space-y-2">
            {groupItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-[18px] border border-border/60 bg-card p-3 ambient-card"
              >
                <button
                  type="button"
                  aria-label={`Check ${item.name}`}
                  onClick={() => void handleToggle(item)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-muted"
                >
                  <span className="h-6 w-6 rounded-full border-2 border-border transition-colors" />
                </button>

                <button
                  type="button"
                  onClick={() => setEditingItem(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {item.name}
                    </p>
                    {item.quantity !== null || item.unit ? (
                      <span className="shrink-0 text-xs font-medium text-muted-foreground">
                        {item.quantity ?? ''} {item.unit ?? ''}
                      </span>
                    ) : null}
                  </div>
                  {item.recipe_title ? (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-brand-text">
                      <ChefHat className="h-3 w-3" />
                      {item.recipe_title}
                    </span>
                  ) : null}
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => setEditingItem(item)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.name}`}
                    disabled={deletingId === item.id}
                    onClick={() => setPendingDeleteItem(item)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-50"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Collapsed Done Section */}
      {checked.length > 0 ? (
        <section className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => setDoneExpanded((prev) => !prev)}
            className="flex min-h-[44px] w-full items-center justify-between px-1 text-sm font-bold text-muted-foreground hover:text-foreground"
          >
            <span>Done ({checked.length})</span>
            <ChevronDown
              className={cn(
                'h-4 w-4 transition-transform',
                doneExpanded ? 'rotate-180' : '',
              )}
            />
          </button>

          {doneExpanded ? (
            <div className="space-y-2">
              {checked.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-[18px] border border-border/40 bg-card/70 p-3 opacity-75"
                >
                  <button
                    type="button"
                    aria-label={`Uncheck ${item.name}`}
                    onClick={() => void handleToggle(item)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald text-[#043927]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingItem(item)}
                    className="min-w-0 flex-1 flex items-baseline justify-between gap-2 text-left"
                  >
                    <p className="truncate text-sm font-medium text-muted-foreground line-through">
                      {item.name}
                    </p>
                    {item.quantity !== null || item.unit ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {item.quantity ?? ''} {item.unit ?? ''}
                      </span>
                    ) : null}
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => setEditingItem(item)}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.name}`}
                      disabled={deletingId === item.id}
                      onClick={() => setPendingDeleteItem(item)}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:text-destructive disabled:opacity-50"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Sticky Move Checked to Pantry CTA */}
      {checked.length > 0 ? (
        <div className="fixed bottom-18 left-1/2 z-40 w-full max-w-md -translate-x-1/2 px-4 py-3 bg-gradient-to-t from-background via-background/95 to-transparent">
          <Button
            type="button"
            disabled={movingToPantry}
            onClick={() => void handleMoveChecked()}
            className="h-12 w-full rounded-full text-sm font-bold fab-shadow"
          >
            {movingToPantry
              ? 'Moving to pantry...'
              : `Move ${checked.length} checked to pantry`}
          </Button>
        </div>
      ) : null}

      <ShoppingItemSheet
        key={editingItem?.id ?? 'closed-shopping-edit'}
        open={Boolean(editingItem)}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
        item={editingItem}
        onSave={handleSaveEdit}
        onDelete={handleDelete}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteItem)}
        title={`Remove "${pendingDeleteItem?.name ?? 'item'}"?`}
        description="This removes the item from your shopping list."
        confirmLabel="Remove"
        loadingLabel="Removing..."
        loading={Boolean(deletingId)}
        onConfirm={async () => {
          if (!pendingDeleteItem) return;
          const id = pendingDeleteItem.id;
          setPendingDeleteItem(null);
          await handleDelete(id);
        }}
        onClose={() => setPendingDeleteItem(null)}
      />
    </div>
  );
}
