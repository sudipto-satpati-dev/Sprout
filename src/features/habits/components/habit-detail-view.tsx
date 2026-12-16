'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  MoreVertical,
  Pencil,
  ShieldCheck,
  Trash2,
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Card } from '@/components/ui/card';
import { HabitFormSheet } from '@/features/habits/components/habit-form-sheet';
import {
  deleteHabitClient,
  upsertHabitLogWithOffline,
} from '@/features/habits/queries';
import {
  buildHabitHeatmap,
  computeHabitStreak,
  formatMonthYear,
  parseYearMonthFromIso,
} from '@/lib/nutrition';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { Habit, HabitLog } from '@/types';

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

interface HabitDetailViewProps {
  userId: string;
  todayIso: string;
  timezone: string;
  initialHabit: Habit;
  initialLogs: HabitLog[];
  protectedDates: string[];
}

export function HabitDetailView({
  userId,
  todayIso,
  timezone,
  initialHabit,
  initialLogs,
  protectedDates,
}: HabitDetailViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const initialYm = parseYearMonthFromIso(todayIso);
  const [viewYear, setViewYear] = useState(initialYm.year);
  const [viewMonth, setViewMonth] = useState(initialYm.month);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [skippingToday, setSkippingToday] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['habit-detail', initialHabit.id],
    queryFn: async () => {
      const supabase = createClient();
      const [hRes, lRes] = await Promise.all([
        supabase
          .from('habits')
          .select('*')
          .eq('id', initialHabit.id)
          .eq('user_id', userId)
          .single(),
        supabase
          .from('habit_logs')
          .select('*')
          .eq('habit_id', initialHabit.id)
          .eq('user_id', userId)
          .order('log_date', { ascending: false }),
      ]);
      if (hRes.error || !hRes.data) throw new Error(hRes.error?.message ?? 'Not found');
      return {
        habit: {
          ...hRes.data,
          target_value:
            hRes.data.target_value !== null ? Number(hRes.data.target_value) : null,
        } as Habit,
        logs: (lRes.data ?? []).map((row) => ({
          ...row,
          value: Number(row.value),
        })) as HabitLog[],
      };
    },
    initialData: { habit: initialHabit, logs: initialLogs },
    staleTime: 30 * 1000,
  });

  const habit = detailQuery.data?.habit ?? initialHabit;
  const logs = detailQuery.data?.logs ?? initialLogs;

  const protectedSet = useMemo(() => new Set(protectedDates), [protectedDates]);

  const streak = useMemo(
    () =>
      computeHabitStreak(habit, logs, {
        todayIso,
        timezone,
        protectedDates: protectedSet,
      }),
    [habit, logs, todayIso, timezone, protectedSet],
  );

  const heatmapCells = useMemo(
    () =>
      buildHabitHeatmap({
        year: viewYear,
        monthIndex0: viewMonth,
        habit,
        logs,
        todayIso,
        protectedDates: protectedSet,
      }),
    [viewYear, viewMonth, habit, logs, todayIso, protectedSet],
  );

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
  }

  async function handleSkipProtectedToday() {
    if (skippingToday) return;
    setSkippingToday(true);
    try {
      setMenuOpen(false);
      const existing = logs.find((l) => l.log_date === todayIso);
      const id = existing?.id ?? generateUuid();
      await upsertHabitLogWithOffline(userId, {
        id,
        habitId: habit.id,
        logDate: todayIso,
        value: 0,
        status: 'skipped_protected',
      });
      void queryClient.invalidateQueries({ queryKey: ['habit-detail', habit.id] });
      void queryClient.invalidateQueries({ queryKey: ['habits', userId] });
    } finally {
      setSkippingToday(false);
    }
  }

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteHabitClient(userId, habit.id);
      void queryClient.invalidateQueries({ queryKey: ['habits', userId] });
      router.replace('/habits');
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="relative flex items-center justify-between">
        <Link
          href="/habits"
          aria-label="Back to habits"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>

        <h2 className="truncate px-3 text-base font-bold text-foreground">
          {habit.name}
        </h2>

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Habit actions"
          aria-expanded={menuOpen}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {menuOpen ? (
          <div className="absolute top-12 right-0 z-30 w-48 rounded-[16px] border border-border bg-card p-1.5 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setEditOpen(true);
              }}
              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[12px] px-3 text-left text-sm font-medium text-foreground hover:bg-muted"
            >
              <Pencil className="h-4 w-4 text-muted-foreground" />
              Edit
            </button>
            <button
              type="button"
              disabled={skippingToday || deleting}
              onClick={() => void handleSkipProtectedToday()}
              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[12px] px-3 text-left text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-sky" />
              {skippingToday ? 'Saving...' : 'Skip today (safe)'}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setMenuOpen(false);
                setConfirmDeleteOpen(true);
              }}
              className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[12px] px-3 text-left text-sm font-medium text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        ) : null}
      </div>

      {/* Streak Hero Card */}
      <Card className="p-5 space-y-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Current streak</p>
          <div className="mt-1 flex items-center gap-2.5">
            <span className="text-4xl font-bold tracking-tight text-foreground">
              {streak.currentStreak}
            </span>
            <span className="text-sm font-semibold text-muted-foreground">
              {streak.unit}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-coral/15 text-coral">
              <Flame className="h-5 w-5" />
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2.5 rounded-[16px] bg-muted/60 px-3.5 py-3">
            <Trophy className="h-4 w-4 shrink-0 text-macro-carbs" />
            <div>
              <p className="text-[11px] text-muted-foreground">Best streak</p>
              <p className="text-sm font-bold text-foreground">
                {streak.bestStreak} {streak.unit}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-[16px] bg-muted/60 px-3.5 py-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald" />
            <div>
              <p className="text-[11px] text-muted-foreground">30d completion</p>
              <p className="text-sm font-bold text-foreground">
                {streak.completionRate30d}%
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Month Heatmap Calendar */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="text-sm font-bold text-foreground">
              {formatMonthYear(viewYear, viewMonth)}
            </h3>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <span>Less</span>
            <span className="h-2.5 w-2.5 rounded-[3px] bg-muted" />
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald/35" />
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald/70" />
            <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald" />
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAY_HEADERS.map((lbl, idx) => (
            <span
              key={idx}
              className="text-[11px] font-semibold text-muted-foreground py-1"
            >
              {lbl}
            </span>
          ))}

          {heatmapCells.map((cell) => {
            const dayNumber = Number(cell.date.slice(8, 10));
            return (
              <div
                key={cell.date}
                title={`${cell.date}: ${cell.status}`}
                className={cn(
                  'flex aspect-square items-center justify-center rounded-[10px] text-xs font-semibold transition-colors',
                  !cell.inMonth && 'opacity-35',
                  cell.status === 'done' && cell.intensity === 4
                    ? 'bg-emerald text-[#043927]'
                    : cell.status === 'done'
                      ? 'bg-emerald/75 text-[#043927]'
                      : cell.status === 'protected'
                        ? 'bg-sky-soft text-sky-700 dark:text-sky border border-sky/40'
                        : cell.status === 'partial'
                          ? 'bg-emerald/35 text-foreground'
                          : 'bg-muted/70 text-muted-foreground',
                  cell.date === todayIso && 'ring-2 ring-foreground/60',
                )}
              >
                {dayNumber}
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-muted-foreground">
          Green = completed · Blue outline = protected rest or sick day.
        </p>
      </Card>

      <HabitFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        userId={userId}
        editingHabit={habit}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${habit.name}"?`}
        description="This removes the habit and its streak history. This cannot be undone."
        confirmLabel="Delete habit"
        loadingLabel="Deleting..."
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
