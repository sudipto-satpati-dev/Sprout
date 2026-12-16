'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Dumbbell, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState, type WheelEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CustomExerciseSheet } from '@/features/workouts/components/custom-exercise-sheet';
import { getWorkoutsOverviewClient, saveWorkoutsSnapshot } from '@/features/workouts/queries';
import type { WorkoutsOverviewData } from '@/features/workouts/types';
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

interface ExerciseLibraryViewProps {
  userId: string;
  todayIso: string;
  initialData: WorkoutsOverviewData;
}

export function ExerciseLibraryView({
  userId,
  todayIso,
  initialData,
}: ExerciseLibraryViewProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleFilterChip>('All');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentFilterChip>('All');
  const [customOpen, setCustomOpen] = useState(false);

  const workoutsQuery = useQuery({
    queryKey: ['workouts', userId],
    queryFn: () => getWorkoutsOverviewClient(userId, todayIso),
    initialData,
    staleTime: 30 * 1000,
  });

  const data = workoutsQuery.data ?? initialData;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.exercises.filter((ex) => {
      if (!matchesMuscleFilter(ex.primary_muscle, muscleFilter)) return false;
      if (equipmentFilter !== 'All') {
        const eq = (ex.equipment ?? 'other').toLowerCase();
        if (eq !== equipmentFilter.toLowerCase()) return false;
      }
      if (q) {
        const haystack = `${ex.name} ${ex.primary_muscle} ${ex.equipment ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data.exercises, search, muscleFilter, equipmentFilter]);

  function handleCreated(ex: Exercise) {
    const prev =
      queryClient.getQueryData<WorkoutsOverviewData>(['workouts', userId]) ?? data;
    const next: WorkoutsOverviewData = {
      ...prev,
      exercises: [...prev.exercises, ex].sort((a, b) => a.name.localeCompare(b.name)),
    };
    queryClient.setQueryData(['workouts', userId], next);
    saveWorkoutsSnapshot(userId, next);
  }

  function handleHorizontalWheel(e: WheelEvent<HTMLDivElement>) {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/workouts"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-foreground hover:text-brand-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Workouts
        </Link>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {filtered.length} shown
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCustomOpen(true)}
            className="h-9 px-3"
          >
            <Plus className="h-3.5 w-3.5" />
            Custom
          </Button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2.5">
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
                  'min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-all',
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
                  'min-h-[32px] shrink-0 rounded-full px-3 text-[11px] font-medium transition-all',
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

      {/* Create Custom Exercise Card */}
      <button
        type="button"
        onClick={() => setCustomOpen(true)}
        className="flex w-full items-center justify-between rounded-[20px] border border-border bg-card p-3.5 text-left ambient-card hover:bg-muted/30 transition-colors"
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

      {/* Exercise List */}
      {filtered.length === 0 ? (
        <Card className="p-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-foreground">No exercises found</p>
          <p className="text-xs text-muted-foreground">
            Try clearing your filters or create a custom exercise.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((ex) => (
            <Link
              key={ex.id}
              href={`/workouts/exercises/${ex.id}`}
              className="block"
            >
              <Card className="flex items-center justify-between gap-3 p-3.5 hover:bg-muted/30 transition-colors">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-primary-soft/60 text-brand-text">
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
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Card>
            </Link>
          ))}
        </div>
      )}

      <CustomExerciseSheet
        open={customOpen}
        onOpenChange={setCustomOpen}
        userId={userId}
        onCreated={handleCreated}
      />
    </div>
  );
}
