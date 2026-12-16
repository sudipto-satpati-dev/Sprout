'use client';

import { Check, ChevronRight, Dumbbell, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type WheelEvent } from 'react';
import { createPortal } from 'react-dom';
import { CustomExerciseSheet } from '@/features/workouts/components/custom-exercise-sheet';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  EQUIPMENT_FILTER_CHIPS,
  formatEquipmentLabel,
  formatMuscleLabel,
  matchesMuscleFilter,
  MUSCLE_FILTER_CHIPS,
  type EquipmentFilterChip,
  type MuscleFilterChip,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { Exercise } from '@/types';

interface ExercisePickerSheetProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  exercises: Exercise[];
  alreadyAddedIds?: ReadonlySet<string>;
  onExerciseCreated?: (exercise: Exercise) => void;
  onConfirmSelection: (selected: Exercise[]) => void;
}

export function ExercisePickerSheet({
  open,
  onClose,
  userId,
  exercises,
  alreadyAddedIds,
  onExerciseCreated,
  onConfirmSelection,
}: ExercisePickerSheetProps) {
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleFilterChip>('All');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilterChip>('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customOpen, setCustomOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (!matchesMuscleFilter(ex.primary_muscle, muscleFilter)) return false;
      if (equipmentFilter !== 'All') {
        const eq = (ex.equipment ?? 'other').toLowerCase();
        if (eq !== equipmentFilter.toLowerCase()) return false;
      }
      if (q) {
        const haystack =
          `${ex.name} ${ex.primary_muscle} ${ex.equipment ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [exercises, search, muscleFilter, equipmentFilter]);

  if (!open) return null;

  function toggleExercise(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleConfirm() {
    const byId = new Map(exercises.map((e) => [e.id, e]));
    const picked = selectedIds
      .map((id) => byId.get(id))
      .filter((x): x is Exercise => Boolean(x));
    setSelectedIds([]);
    onConfirmSelection(picked);
    onClose();
  }

  function handleHorizontalWheel(e: WheelEvent<HTMLDivElement>) {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  }

  const dialog = (
    <div
      className="fixed inset-0 z-[65] flex flex-col bg-background"
      role="dialog"
      aria-modal="true"
      aria-label="Add exercise"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-border/50 bg-background/95 backdrop-blur-md safe-top">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                onClose();
              }}
              aria-label="Close exercise picker"
              className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-foreground hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground leading-tight">
                Add exercise
              </h1>
              <p className="text-[11px] font-medium text-muted-foreground">
                {filtered.length} shown
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCustomOpen(true)}
            className="h-9 px-3 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Custom
          </Button>
        </div>

        {/* Search & Filters */}
        <div className="mx-auto max-w-md space-y-2.5 px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search exercises..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 pr-9"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div
            onWheel={handleHorizontalWheel}
            className="flex gap-2 overflow-x-auto touch-pan-x pb-0.5 no-scrollbar -mx-4 px-4"
          >
            {MUSCLE_FILTER_CHIPS.map((chip) => {
              const active = muscleFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setMuscleFilter(chip)}
                  className={cn(
                    'min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-all active:scale-95',
                    active
                      ? 'bg-emerald text-[#043927]'
                      : 'border border-border bg-card text-muted-foreground hover:bg-muted',
                  )}
                >
                  {chip}
                </button>
              );
            })}
          </div>

          <div
            onWheel={handleHorizontalWheel}
            className="flex gap-1.5 overflow-x-auto touch-pan-x pb-0.5 no-scrollbar -mx-4 px-4"
          >
            {EQUIPMENT_FILTER_CHIPS.map((chip) => {
              const active = equipmentFilter === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setEquipmentFilter(chip)}
                  className={cn(
                    'min-h-[32px] shrink-0 rounded-full px-3 text-[11px] font-medium transition-all active:scale-95',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted',
                  )}
                >
                  {chip === 'All' ? 'All equipment' : chip}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Scrollable Exercise List */}
      <div className="mx-auto w-full max-w-md flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          className="flex w-full items-center justify-between rounded-[20px] border border-border bg-card p-3.5 text-left ambient-card hover:bg-muted/40 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">Create custom exercise</p>
              <p className="text-xs text-muted-foreground">
                Add your own movement &amp; targets
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </button>

        {filtered.length === 0 ? (
          <div className="rounded-[20px] border border-border bg-card p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">No matching exercises</p>
            <p className="text-xs text-muted-foreground">
              Try another filter or create a custom exercise above.
            </p>
          </div>
        ) : (
          filtered.map((ex) => {
            const isSelected = selectedIds.includes(ex.id);
            const alreadyInWorkout = alreadyAddedIds?.has(ex.id) ?? false;

            return (
              <div
                key={ex.id}
                onClick={() => toggleExercise(ex.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleExercise(ex.id);
                  }
                }}
                className={cn(
                  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border p-3.5 transition-all active:scale-[0.99] ambient-card',
                  isSelected
                    ? 'border-emerald bg-primary-soft/50'
                    : 'border-border/70 bg-card hover:bg-muted/30',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]',
                      isSelected
                        ? 'bg-primary-soft text-brand-text'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Dumbbell className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {ex.name}
                      </p>
                      {ex.created_by ? (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Custom
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatMuscleLabel(ex.primary_muscle)} ·{' '}
                      {formatEquipmentLabel(ex.equipment)}
                      {alreadyInWorkout ? ' · Already added' : ''}
                    </p>
                  </div>
                </div>

                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors',
                    isSelected
                      ? 'bg-emerald text-[#043927]'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {isSelected ? (
                    <Check className="h-4 w-4" strokeWidth={2.5} />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Sticky Bottom CTA */}
      <div className="shrink-0 border-t border-border/50 bg-background/95 backdrop-blur-md px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md">
          <Button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleConfirm}
            className="w-full"
          >
            {selectedIds.length === 0
              ? 'Select exercises to add'
              : selectedIds.length === 1
                ? 'Add 1 exercise'
                : `Add ${selectedIds.length} exercises`}
          </Button>
        </div>
      </div>

      <CustomExerciseSheet
        open={customOpen}
        onOpenChange={setCustomOpen}
        userId={userId}
        onCreated={(exercise) => {
          onExerciseCreated?.(exercise);
          setSelectedIds((prev) => [...prev, exercise.id]);
        }}
      />
    </div>
  );

  if (!mounted || typeof document === 'undefined') {
    return dialog;
  }

  return createPortal(dialog, document.body);
}
