'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Calendar,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Smile,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { CalendarSheet } from '@/components/shared/calendar-sheet';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  applyOptimisticDiaryItems,
  deleteMealLogItemWithOffline,
  getDiaryDayClient,
  recomputeDiaryTotals,
  saveDiarySnapshot,
  saveMealLogWithOffline,
  toggleMealHomeCookedWithOffline,
  updateMealLogItemWithOffline,
} from '@/features/food/log-queries';
import {
  createEmptyDiaryDay,
  type DiaryDayData,
  type DiaryItemView,
} from '@/features/food/log-types';
import {
  formatFriendlyDate,
  getShortWeekdayLabel,
  round1,
  shiftIsoDate,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { MealEnum } from '@/types';

const MEAL_ORDER: { id: MealEnum; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
];

interface FoodDiaryViewProps {
  userId: string;
  todayIso: string;
  initialDate: string;
  initialDiary: DiaryDayData;
  targets: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  hideCalories: boolean;
}

export function FoodDiaryView({
  userId,
  todayIso,
  initialDate,
  initialDiary,
  targets,
  hideCalories,
}: FoodDiaryViewProps) {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [stripAnchorDate, setStripAnchorDate] = useState(initialDate);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [copying, setCopying] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const stripScrollRef = useRef<HTMLDivElement | null>(null);
  const stripDidMountRef = useRef(false);

  // Edit-item modal state
  const [editingTarget, setEditingTarget] = useState<{
    meal: MealEnum;
    item: DiaryItemView;
  } | null>(null);
  const [editQty, setEditQty] = useState<number>(1);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [pendingDeleteTarget, setPendingDeleteTarget] = useState<{
    meal: MealEnum;
    item: DiaryItemView;
  } | null>(null);

  const diaryQuery = useQuery({
    queryKey: ['diary', userId, selectedDate],
    queryFn: () => getDiaryDayClient(userId, selectedDate),
    initialData: selectedDate === initialDate ? initialDiary : undefined,
    staleTime: 30 * 1000,
  });

  const diary = diaryQuery.data ?? createEmptyDiaryDay(selectedDate);
  const stripDates = useMemo(
    () =>
      Array.from({ length: 121 }, (_, idx) => shiftIsoDate(stripAnchorDate, idx - 60)),
    [stripAnchorDate],
  );
  const remainingKcal = Math.round(targets.kcal - diary.totals.kcal);

  useEffect(() => {
    const firstStripDate = stripDates[0];
    const lastStripDate = stripDates[stripDates.length - 1];
    if (
      firstStripDate &&
      lastStripDate &&
      (selectedDate < firstStripDate || selectedDate > lastStripDate)
    ) {
      const timer = window.setTimeout(() => {
        setStripAnchorDate(selectedDate);
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const container = stripScrollRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-date="${selectedDate}"]`,
    );
    if (!activeEl) return;

    const behavior: ScrollBehavior = stripDidMountRef.current ? 'smooth' : 'auto';
    stripDidMountRef.current = true;
    activeEl.scrollIntoView({
      behavior,
      inline: 'center',
      block: 'nearest',
    });
  }, [selectedDate, stripDates]);

  function showTransientStatus(msg: string) {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((cur) => (cur === msg ? null : cur));
    }, 3500);
  }

  async function handleToggleHomeCooked(meal: MealEnum, nextValue: boolean) {
    const queryKey = ['diary', userId, selectedDate];
    const previous = queryClient.getQueryData<DiaryDayData>(queryKey) ?? diary;

    const optimistic: DiaryDayData = {
      ...previous,
      meals: {
        ...previous.meals,
        [meal]: {
          ...previous.meals[meal],
          isHomeCooked: nextValue,
        },
      },
    };
    queryClient.setQueryData(queryKey, optimistic);
    saveDiarySnapshot(userId, selectedDate, optimistic);

    // If no meal_logs row exists on DB yet, toggling only sets default state until items are added
    if (previous.meals[meal].mealLogIds.length === 0) return;

    try {
      await toggleMealHomeCookedWithOffline(userId, selectedDate, meal, nextValue);
      void queryClient.invalidateQueries({ queryKey });
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveDiarySnapshot(userId, selectedDate, previous);
    } finally {
      setDeletingItemId(null);
    }
  }

  async function handleDeleteItem(meal: MealEnum, itemId: string) {
    setDeletingItemId(itemId);
    const queryKey = ['diary', userId, selectedDate];
    const previous = queryClient.getQueryData<DiaryDayData>(queryKey) ?? diary;

    const optimistic = recomputeDiaryTotals({
      ...previous,
      meals: {
        ...previous.meals,
        [meal]: {
          ...previous.meals[meal],
          items: previous.meals[meal].items.filter((it) => it.id !== itemId),
        },
      },
    });
    queryClient.setQueryData(queryKey, optimistic);
    saveDiarySnapshot(userId, selectedDate, optimistic);

    try {
      const { queued } = await deleteMealLogItemWithOffline(userId, itemId);
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      } else {
        showTransientStatus('Removed locally · will sync when online');
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveDiarySnapshot(userId, selectedDate, previous);
    } finally {
      setDeletingItemId(null);
    }
  }

  function openEditItem(meal: MealEnum, item: DiaryItemView) {
    setEditingTarget({ meal, item });
    setEditQty(item.quantity);
  }

  async function handleSaveEditItem() {
    if (!editingTarget || savingEdit) return;
    const { meal, item } = editingTarget;
    const safeQty = Math.max(0.1, round1(editQty));
    const ratio = item.quantity > 0 ? safeQty / item.quantity : 1;

    const updatedItem: DiaryItemView = {
      ...item,
      quantity: safeQty,
      grams: round1(item.grams * ratio),
      kcal: round1(item.kcal * ratio),
      protein_g: round1(item.protein_g * ratio),
      carbs_g: round1(item.carbs_g * ratio),
      fat_g: round1(item.fat_g * ratio),
      fiber_g: round1(item.fiber_g * ratio),
    };

    const queryKey = ['diary', userId, selectedDate];
    const previous = queryClient.getQueryData<DiaryDayData>(queryKey) ?? diary;

    const optimistic = recomputeDiaryTotals({
      ...previous,
      meals: {
        ...previous.meals,
        [meal]: {
          ...previous.meals[meal],
          items: previous.meals[meal].items.map((it) =>
            it.id === item.id ? updatedItem : it,
          ),
        },
      },
    });

    setSavingEdit(true);
    queryClient.setQueryData(queryKey, optimistic);
    saveDiarySnapshot(userId, selectedDate, optimistic);

    try {
      const { queued } = await updateMealLogItemWithOffline(userId, {
        itemId: item.id,
        quantity: updatedItem.quantity,
        unit: updatedItem.unit,
        grams: updatedItem.grams,
        kcal: updatedItem.kcal,
        protein_g: updatedItem.protein_g,
        carbs_g: updatedItem.carbs_g,
        fat_g: updatedItem.fat_g,
        fiber_g: updatedItem.fiber_g,
      });
      setEditingTarget(null);
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveDiarySnapshot(userId, selectedDate, previous);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCopyYesterday() {
    if (copying) return;
    setCopying(true);
    try {
      const yesterdayIso = shiftIsoDate(selectedDate, -1);
      const yesterdayData = await getDiaryDayClient(userId, yesterdayIso);

      let copiedCount = 0;
      let anyQueued = false;
      const queryKey = ['diary', userId, selectedDate];
      let workingDiary = queryClient.getQueryData<DiaryDayData>(queryKey) ?? diary;

      for (const { id: meal } of MEAL_ORDER) {
        const yMeal = yesterdayData.meals[meal];
        if (yMeal.items.length === 0) continue;

        const mealLogId = workingDiary.meals[meal].primaryMealLogId ?? generateUuid();
        const clonedItems = yMeal.items.map((it) => ({
          id: generateUuid(),
          food_id: it.food_id,
          name: it.name,
          quantity: it.quantity,
          unit: it.unit,
          grams: it.grams,
          kcal: it.kcal,
          protein_g: it.protein_g,
          carbs_g: it.carbs_g,
          fat_g: it.fat_g,
          fiber_g: it.fiber_g,
          source: it.source,
          match_confidence: it.match_confidence,
        }));

        workingDiary = applyOptimisticDiaryItems(
          workingDiary,
          selectedDate,
          meal,
          mealLogId,
          yMeal.isHomeCooked,
          clonedItems.map((it) => ({ ...it, meal_log_id: mealLogId })),
        );
        queryClient.setQueryData(queryKey, workingDiary);
        saveDiarySnapshot(userId, selectedDate, workingDiary);

        const { queued } = await saveMealLogWithOffline(userId, {
          mealLogId,
          logDate: selectedDate,
          meal,
          isHomeCooked: yMeal.isHomeCooked,
          items: clonedItems,
        });
        if (queued) anyQueued = true;
        copiedCount += clonedItems.length;
      }

      if (copiedCount === 0) {
        showTransientStatus('Nothing logged yesterday to copy.');
      } else {
        if (!anyQueued) {
          void queryClient.invalidateQueries({ queryKey });
        }
        showTransientStatus(
          anyQueued
            ? `Copied ${copiedCount} items offline · will sync when online`
            : `Copied ${copiedCount} items from yesterday`,
        );
      }
    } catch {
      showTransientStatus('Could not copy yesterday’s meals.');
    } finally {
      setCopying(false);
    }
  }

  const homeCookedRatioPct =
    diary.weeklyHomeCooked.totalMeals > 0
      ? Math.round(
          (diary.weeklyHomeCooked.homeMeals / diary.weeklyHomeCooked.totalMeals) * 100,
        )
      : 0;

  return (
    <div className="space-y-4">
      {/* Date Navigation Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSelectedDate((d) => shiftIsoDate(d, -1))}
          aria-label="Previous day"
          className="flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => setCalendarOpen(true)}
          aria-label="Open calendar to choose date"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-base font-bold tracking-tight text-foreground hover:bg-muted active:scale-98 transition-all"
        >
          <Calendar className="h-4 w-4 text-brand-text" />
          <span>{formatFriendlyDate(selectedDate, todayIso)}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </button>

        <button
          type="button"
          onClick={() => setSelectedDate((d) => shiftIsoDate(d, 1))}
          aria-label="Next day"
          className="flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Horizontally Scrollable Date Strip */}
      <div
        ref={stripScrollRef}
        className="flex items-center gap-1.5 overflow-x-auto touch-pan-x pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {stripDates.map((iso) => {
          const active = iso === selectedDate;
          const isToday = iso === todayIso;
          const dayNum = Number.parseInt(iso.slice(8, 10), 10);
          const weekday = getShortWeekdayLabel(iso).slice(0, 1);
          const monthBadge =
            dayNum === 1
              ? new Intl.DateTimeFormat('en-US', {
                  month: 'short',
                  timeZone: 'UTC',
                }).format(new Date(`${iso}T00:00:00Z`))
              : null;

          return (
            <button
              key={iso}
              type="button"
              data-date={iso}
              onClick={() => setSelectedDate(iso)}
              aria-label={`View ${iso}`}
              aria-current={active ? 'date' : undefined}
              className={cn(
                'flex min-h-[54px] w-[48px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] py-1.5 transition-all',
                active
                  ? 'bg-emerald text-[#043927] font-bold shadow-xs'
                  : isToday
                    ? 'bg-primary-soft text-brand-text font-semibold'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'text-[11px] uppercase',
                  monthBadge && !active ? 'font-bold text-brand-text' : '',
                )}
              >
                {monthBadge ?? weekday}
              </span>
              <span className="text-sm">{dayNum}</span>
            </button>
          );
        })}
      </div>

      {/* Daily Summary Card */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          {hideCalories ? (
            <div>
              <p className="text-sm font-semibold text-foreground">Daily nourishment</p>
              <p className="text-xs text-muted-foreground">Calorie numbers hidden</p>
            </div>
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight text-foreground">
                {Math.round(diary.totals.kcal).toLocaleString()}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                / {targets.kcal.toLocaleString()} kcal
              </span>
            </div>
          )}

          {!hideCalories ? (
            <Badge variant={remainingKcal >= 0 ? 'emerald' : 'amber'}>
              {remainingKcal >= 0
                ? `${remainingKcal.toLocaleString()} kcal left`
                : `${Math.abs(remainingKcal).toLocaleString()} kcal over`}
            </Badge>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            {
              label: 'Protein',
              value: diary.totals.protein_g,
              target: targets.protein,
              barClass: 'bg-macro-protein',
            },
            {
              label: 'Carbs',
              value: diary.totals.carbs_g,
              target: targets.carbs,
              barClass: 'bg-macro-carbs',
            },
            {
              label: 'Fat',
              value: diary.totals.fat_g,
              target: targets.fat,
              barClass: 'bg-macro-fat',
            },
          ].map((m) => {
            const pct = m.target > 0 ? Math.min(100, (m.value / m.target) * 100) : 0;
            return (
              <div key={m.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{m.label}</span>
                  <span className="font-bold text-foreground">
                    {Math.round(m.value)}g
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full rounded-full transition-all', m.barClass)}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Quick Actions Row */}
      <div className="flex items-center gap-2">
        <Button asChild size="sm" className="flex-1">
          <Link href={`/food/add?date=${selectedDate}`}>
            <Plus className="h-4 w-4" />
            Add food
          </Link>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={copying}
          onClick={() => void handleCopyYesterday()}
          className="shrink-0"
        >
          {copying ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          Copy yesterday
        </Button>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="shrink-0 px-3"
          title="Browse food database"
        >
          <Link href="/food/database" aria-label="Open food database">
            <BookOpen className="h-4 w-4" />
            DB
          </Link>
        </Button>
      </div>

      {statusNote ? (
        <div
          role="status"
          className="rounded-[14px] bg-primary-soft px-3.5 py-2 text-xs font-semibold text-brand-text"
        >
          {statusNote}
        </div>
      ) : null}

      {/* Loading Skeleton */}
      {diaryQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-[20px]" />
          ))}
        </div>
      ) : (
        /* Four Meal Cards */
        <div className="space-y-3">
          {MEAL_ORDER.every((m) => diary.meals[m.id].items.length === 0) ? (
            <Card className="flex items-center gap-3.5 p-4">
              <Image
                src="/empty-states/no-meals-logged.png"
                alt="No meals logged yet"
                width={72}
                height={72}
                className="h-16 w-16 shrink-0 object-contain"
              />
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-foreground">
                  No meals logged yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Tap Add food above or pick a meal slot below to start logging.
                </p>
              </div>
            </Card>
          ) : null}
          {MEAL_ORDER.map(({ id: mealId, label }) => {
            const group = diary.meals[mealId];
            return (
              <Card key={mealId} className="p-4 space-y-3">
                {/* Meal Card Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-base font-bold text-foreground">{label}</h3>
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleHomeCooked(mealId, !group.isHomeCooked)
                      }
                      aria-label={`Toggle ${label} home-cooked vs eating out`}
                      className={cn(
                        'inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors',
                        group.isHomeCooked
                          ? 'bg-primary-soft text-brand-text'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {group.isHomeCooked ? (
                        <>
                          <ChefHat className="h-3 w-3" />
                          Home-cooked
                        </>
                      ) : (
                        <>
                          <Store className="h-3 w-3" />
                          Eating out
                        </>
                      )}
                    </button>
                  </div>

                  {!hideCalories ? (
                    <span className="text-sm font-bold text-foreground shrink-0">
                      {Math.round(group.totals.kcal)} kcal
                    </span>
                  ) : null}
                </div>

                {/* Items List or Empty Prompt */}
                {group.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-1">
                    Nothing logged yet — ready when you are.
                  </p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <button
                          type="button"
                          onClick={() => openEditItem(mealId, item)}
                          className="min-w-0 flex-1 text-left rounded-lg py-0.5 hover:opacity-80"
                        >
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.name}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs text-muted-foreground">
                              {item.quantity} {item.unit} ({Math.round(item.grams)} g)
                            </span>
                            {item.source === 'db' ? (
                              <Badge variant="emerald" className="px-2 py-0 text-[10px]">
                                Database
                              </Badge>
                            ) : item.source === 'ai' ? (
                              <Badge variant="amber" className="px-2 py-0 text-[10px]">
                                AI estimate
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="px-2 py-0 text-[10px]">
                                Manual
                              </Badge>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {!hideCalories ? (
                            <span className="text-xs font-bold text-foreground mr-1">
                              {Math.round(item.kcal)} kcal
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEditItem(mealId, item)}
                            aria-label={`Edit ${item.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingItemId === item.id}
                            onClick={() =>
                              setPendingDeleteTarget({ meal: mealId, item })
                            }
                            aria-label={`Delete ${item.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                          >
                            {deletingItemId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* + Add food footer */}
                <div className="border-t border-border/50 pt-2">
                  <Link
                    href={`/food/add?meal=${mealId}&date=${selectedDate}`}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[12px] text-xs font-semibold text-brand-text hover:bg-primary-soft transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add food
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Weekly Home-Cooked Ratio Card */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Smile className="h-4 w-4" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            Home-cooked this week: {diary.weeklyHomeCooked.homeMeals} of{' '}
            {diary.weeklyHomeCooked.totalMeals}{' '}
            {diary.weeklyHomeCooked.totalMeals === 1 ? 'meal' : 'meals'}
          </p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-emerald transition-all duration-300"
            style={{ width: `${homeCookedRatioPct}%` }}
          />
        </div>
      </Card>

      {/* Edit Item Sheet */}
      {editingTarget ? (
        <BottomSheetBackdrop
          ariaLabel="Edit logged item"
          onClose={() => setEditingTarget(null)}
        >
          <div className="w-full max-w-md rounded-t-[24px] border-t border-border bg-card px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-foreground">
                  {editingTarget.item.name}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Adjust quantity ({editingTarget.item.unit})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTarget(null)}
                aria-label="Close edit dialog"
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-[16px] bg-muted/60 p-3">
              <button
                type="button"
                aria-label="Decrease edit quantity"
                onClick={() =>
                  setEditQty((q) =>
                    Math.max(
                      editingTarget.item.unit === 'g' || editingTarget.item.unit === 'ml'
                        ? 10
                        : 0.5,
                      round1(
                        q -
                          (editingTarget.item.unit === 'g' ||
                          editingTarget.item.unit === 'ml'
                            ? 25
                            : 0.5),
                      ),
                    ),
                  )
                }
                className="flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground shadow-xs"
              >
                <Minus className="h-4 w-4" />
              </button>

              <div className="text-center">
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  value={editQty}
                  onChange={(e) => {
                    const v = Number.parseFloat(e.target.value);
                    if (Number.isFinite(v) && v > 0) setEditQty(v);
                  }}
                  aria-label="Quantity value"
                  className="w-24 bg-transparent text-center text-2xl font-bold text-foreground focus:outline-none"
                />
                <p className="text-xs text-muted-foreground">
                  {editingTarget.item.unit} ·{' '}
                  {Math.round(
                    editingTarget.item.grams *
                      (editQty / (editingTarget.item.quantity || 1)),
                  )}{' '}
                  g
                  {!hideCalories
                    ? ` · ${Math.round(
                        editingTarget.item.kcal *
                          (editQty / (editingTarget.item.quantity || 1)),
                      )} kcal`
                    : ''}
                </p>
              </div>

              <button
                type="button"
                aria-label="Increase edit quantity"
                onClick={() =>
                  setEditQty((q) =>
                    round1(
                      q +
                        (editingTarget.item.unit === 'g' ||
                        editingTarget.item.unit === 'ml'
                          ? 25
                          : 0.5),
                    ),
                  )
                }
                className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={savingEdit || Boolean(deletingItemId)}
                onClick={() => {
                  const target = editingTarget;
                  setEditingTarget(null);
                  setPendingDeleteTarget(target);
                }}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
              <Button
                type="button"
                disabled={savingEdit}
                onClick={() => void handleSaveEditItem()}
                className="flex-1"
              >
                {savingEdit ? 'Saving...' : 'Update item'}
              </Button>
            </div>
          </div>
        </BottomSheetBackdrop>
      ) : null}
      <CalendarSheet
        open={calendarOpen}
        onOpenChange={setCalendarOpen}
        selectedDate={selectedDate}
        todayIso={todayIso}
        onSelectDate={setSelectedDate}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteTarget)}
        title={`Delete "${pendingDeleteTarget?.item.name ?? 'food item'}"?`}
        description="This removes the item from your meal log for this day."
        confirmLabel="Delete"
        loadingLabel="Deleting..."
        loading={Boolean(deletingItemId)}
        onConfirm={async () => {
          if (!pendingDeleteTarget) return;
          const target = pendingDeleteTarget;
          setPendingDeleteTarget(null);
          await handleDeleteItem(target.meal, target.item.id);
        }}
        onClose={() => setPendingDeleteTarget(null)}
      />
    </div>
  );
}
