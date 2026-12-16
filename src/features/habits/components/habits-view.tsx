'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Flame,
  HeartHandshake,
  Leaf,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Target,
  Thermometer,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  saveCheckinsSnapshot,
  upsertDailyCheckinWithOffline,
} from '@/features/checkins/queries';
import type { CheckinsOverviewData } from '@/features/checkins/types';
import { HabitFormSheet } from '@/features/habits/components/habit-form-sheet';
import {
  resolveHabitColor,
  resolveHabitIcon,
} from '@/features/habits/components/habit-icon';
import {
  createHabitClient,
  deleteHabitLogWithOffline,
  getHabitsOverviewClient,
  saveHabitsSnapshot,
  upsertHabitLogWithOffline,
} from '@/features/habits/queries';
import {
  getGoalLabel,
  getHabitRecommendations,
  normalizeHabitNameKey,
  type HabitRecommendation,
  type HabitSuggestionCategory,
} from '@/features/habits/recommendations';
import type { HabitFormInput } from '@/features/habits/schemas';
import type { HabitsOverviewData } from '@/features/habits/types';
import {
  computeHabitStreak,
  formatFriendlyDate,
  getShortWeekdayLabel,
  getWeekDates,
  isHabitLogCompleted,
  parseHabitSchedule,
  shiftIsoDate,
  type Goal,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';
import type { DailyCheckin, Habit, HabitLog } from '@/types';

interface HabitsViewProps {
  userId: string;
  todayIso: string;
  timezone: string;
  goal?: Goal | null;
  initialData: HabitsOverviewData;
}

export function HabitsView({
  userId,
  todayIso,
  timezone,
  goal = 'maintain',
  initialData,
}: HabitsViewProps) {
  const queryClient = useQueryClient();
  const dateStripRef = useRef<HTMLDivElement | null>(null);
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const stripDates = useMemo(() => {
    const currentWeek = getWeekDates(todayIso);
    const firstMonday = shiftIsoDate(currentWeek[0] ?? todayIso, -35); // 6 Mon-Sun weeks
    return Array.from({ length: 42 }, (_, idx) => shiftIsoDate(firstMonday, idx));
  }, [todayIso]);

  useEffect(() => {
    const el = dateStripRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [todayIso]);
  const [createOpen, setCreateOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState<HabitFormInput | null>(null);
  const [suggestionsOpen, setSuggestionsOpen] = useState(
    initialData.habits.length === 0,
  );
  const [suggestionCategory, setSuggestionCategory] =
    useState<HabitSuggestionCategory>('goal');
  const [addingRecId, setAddingRecId] = useState<string | null>(null);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [numericHabit, setNumericHabit] = useState<Habit | null>(null);
  const [numericInput, setNumericInput] = useState('');
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);
  const [busyProtection, setBusyProtection] = useState(false);

  const habitsQuery = useQuery({
    queryKey: ['habits', userId],
    queryFn: () => getHabitsOverviewClient(userId, todayIso),
    initialData,
    staleTime: 30 * 1000,
  });

  const data = habitsQuery.data ?? initialData;
  const protectedSet = useMemo(
    () => new Set(data.protectedDates),
    [data.protectedDates],
  );
  const selectedIsProtected = protectedSet.has(selectedDate);

  const logsByHabitId = useMemo(() => {
    const map = new Map<string, HabitLog[]>();
    for (const log of data.logs) {
      const list = map.get(log.habit_id) ?? [];
      list.push(log);
      map.set(log.habit_id, list);
    }
    return map;
  }, [data.logs]);

  const stripCompletionByDate = useMemo(() => {
    const counts = new Map<string, { done: number; total: number }>();
    for (const d of stripDates) {
      counts.set(d, { done: 0, total: data.habits.length });
    }
    for (const habit of data.habits) {
      const logs = logsByHabitId.get(habit.id) ?? [];
      for (const log of logs) {
        const cur = counts.get(log.log_date);
        if (cur && isHabitLogCompleted(habit, log)) {
          cur.done += 1;
        }
      }
    }
    return counts;
  }, [stripDates, data.habits, logsByHabitId]);

  const selectedWeekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const habitCards = useMemo(() => {
    return data.habits.map((habit) => {
      const logs = logsByHabitId.get(habit.id) ?? [];
      const streak = computeHabitStreak(habit, logs, {
        todayIso,
        timezone,
        protectedDates: protectedSet,
      });
      const selectedLog = logs.find((l) => l.log_date === selectedDate) ?? null;
      const schedule = parseHabitSchedule(habit.schedule);

      const weekDots = selectedWeekDates.map((d) => {
        const log = logs.find((l) => l.log_date === d);
        if (isHabitLogCompleted(habit, log)) {
          return { date: d, status: 'done' as const };
        }
        if (protectedSet.has(d) || log?.status === 'skipped_protected') {
          return { date: d, status: 'protected' as const };
        }
        if (habit.kind === 'numeric' && log && log.value > 0) {
          return { date: d, status: 'partial' as const };
        }
        return { date: d, status: 'pending' as const };
      });

      return { habit, streak, selectedLog, schedule, weekDots };
    });
  }, [
    data.habits,
    logsByHabitId,
    todayIso,
    timezone,
    protectedSet,
    selectedDate,
    selectedWeekDates,
  ]);

  async function toggleBooleanHabit(habit: Habit, existingLog: HabitLog | null) {
    if (busyHabitId === habit.id) return;
    setBusyHabitId(habit.id);
    const queryKey = ['habits', userId];
    const previous = queryClient.getQueryData<HabitsOverviewData>(queryKey) ?? data;
    const isCurrentlyDone = isHabitLogCompleted(habit, existingLog ?? undefined);

    if (isCurrentlyDone) {
      const optimistic: HabitsOverviewData = {
        ...previous,
        logs: previous.logs.filter(
          (l) => !(l.habit_id === habit.id && l.log_date === selectedDate),
        ),
      };
      queryClient.setQueryData(queryKey, optimistic);
      saveHabitsSnapshot(userId, optimistic);

      try {
        const { queued } = await deleteHabitLogWithOffline(
          userId,
          habit.id,
          selectedDate,
        );
        if (!queued) {
          void queryClient.invalidateQueries({ queryKey });
        }
      } catch {
        queryClient.setQueryData(queryKey, previous);
        saveHabitsSnapshot(userId, previous);
      } finally {
        setBusyHabitId(null);
      }
      return;
    }

    const logId = existingLog?.id ?? generateUuid();
    const newLog: HabitLog = {
      id: logId,
      habit_id: habit.id,
      user_id: userId,
      log_date: selectedDate,
      value: 1,
      status: 'done',
      created_at: new Date().toISOString(),
    };
    const optimistic: HabitsOverviewData = {
      ...previous,
      logs: [
        newLog,
        ...previous.logs.filter(
          (l) => !(l.habit_id === habit.id && l.log_date === selectedDate),
        ),
      ],
    };
    queryClient.setQueryData(queryKey, optimistic);
    saveHabitsSnapshot(userId, optimistic);

    try {
      const { queued } = await upsertHabitLogWithOffline(userId, {
        id: logId,
        habitId: habit.id,
        logDate: selectedDate,
        value: 1,
        status: 'done',
      });
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveHabitsSnapshot(userId, previous);
    } finally {
      setBusyHabitId(null);
    }
  }

  function openNumericModal(habit: Habit, existingLog: HabitLog | null) {
    setNumericHabit(habit);
    setNumericInput(
      existingLog ? String(existingLog.value) : String(habit.target_value ?? 1),
    );
  }

  async function saveNumericHabit() {
    if (!numericHabit) return;
    const val = Number.parseFloat(numericInput);
    if (!Number.isFinite(val) || val < 0) return;

    const habit = numericHabit;
    setNumericHabit(null);

    const queryKey = ['habits', userId];
    const previous = queryClient.getQueryData<HabitsOverviewData>(queryKey) ?? data;
    const existingLog = previous.logs.find(
      (l) => l.habit_id === habit.id && l.log_date === selectedDate,
    );

    if (val === 0) {
      const optimistic: HabitsOverviewData = {
        ...previous,
        logs: previous.logs.filter(
          (l) => !(l.habit_id === habit.id && l.log_date === selectedDate),
        ),
      };
      queryClient.setQueryData(queryKey, optimistic);
      saveHabitsSnapshot(userId, optimistic);
      await deleteHabitLogWithOffline(userId, habit.id, selectedDate);
      return;
    }

    const target = habit.target_value ?? 1;
    const status = val >= target ? 'done' : 'missed';
    const logId = existingLog?.id ?? generateUuid();
    const newLog: HabitLog = {
      id: logId,
      habit_id: habit.id,
      user_id: userId,
      log_date: selectedDate,
      value: val,
      status,
      created_at: new Date().toISOString(),
    };

    const optimistic: HabitsOverviewData = {
      ...previous,
      logs: [
        newLog,
        ...previous.logs.filter(
          (l) => !(l.habit_id === habit.id && l.log_date === selectedDate),
        ),
      ],
    };
    queryClient.setQueryData(queryKey, optimistic);
    saveHabitsSnapshot(userId, optimistic);

    try {
      const { queued } = await upsertHabitLogWithOffline(userId, {
        id: logId,
        habitId: habit.id,
        logDate: selectedDate,
        value: val,
        status,
      });
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveHabitsSnapshot(userId, previous);
    }
  }

  const recommendations = useMemo(() => getHabitRecommendations(goal), [goal]);
  const existingNameKeys = useMemo(
    () => new Set(data.habits.map((h) => normalizeHabitNameKey(h.name))),
    [data.habits],
  );
  const activeRecommendations: HabitRecommendation[] =
    suggestionCategory === 'goal'
      ? recommendations.forGoal
      : suggestionCategory === 'healthy'
        ? recommendations.healthy
        : recommendations.community;

  async function quickAddRecommendation(rec: HabitRecommendation) {
    if (addingRecId) return;
    setAddingRecId(rec.id);
    setSuggestionError(null);
    try {
      const saved = await createHabitClient(userId, rec.template);
      const queryKey = ['habits', userId];
      const prev = queryClient.getQueryData<HabitsOverviewData>(queryKey) ?? data;
      const nextData: HabitsOverviewData = {
        ...prev,
        habits: [...prev.habits, saved],
      };
      queryClient.setQueryData(queryKey, nextData);
      saveHabitsSnapshot(userId, nextData);
      void queryClient.invalidateQueries({ queryKey });
    } catch (err) {
      setSuggestionError(
        err instanceof Error ? err.message : 'Could not add habit. Please try again.',
      );
    } finally {
      setAddingRecId(null);
    }
  }

  async function toggleDayProtection(mode: 'rest' | 'sick') {
    if (busyProtection) return;
    setBusyProtection(true);
    const queryKey = ['habits', userId];
    const checkinsKey = ['checkins', userId];
    const previous = queryClient.getQueryData<HabitsOverviewData>(queryKey) ?? data;
    const prevCheckins =
      queryClient.getQueryData<CheckinsOverviewData>(checkinsKey);

    const existing =
      (selectedDate === todayIso ? previous.todayCheckin : null) ??
      prevCheckins?.history.find((c) => c.log_date === selectedDate) ??
      null;

    const nextIsRest =
      mode === 'rest' ? !(existing?.is_rest_day ?? selectedIsProtected) : Boolean(existing?.is_rest_day);
    const nextIsSick =
      mode === 'sick' ? !(existing?.is_sick_day ?? false) : Boolean(existing?.is_sick_day);
    const nextProtected = nextIsRest || nextIsSick;

    const nextProtectedDates = nextProtected
      ? Array.from(new Set([...previous.protectedDates, selectedDate]))
      : previous.protectedDates.filter((d) => d !== selectedDate);

    const checkinId = existing?.id ?? generateUuid();
    const updatedCheckin: DailyCheckin = {
      id: checkinId,
      user_id: userId,
      log_date: selectedDate,
      sleep_hours: existing?.sleep_hours ?? null,
      bed_time: existing?.bed_time ?? null,
      wake_time: existing?.wake_time ?? null,
      mood: existing?.mood ?? null,
      energy: existing?.energy ?? null,
      stress: existing?.stress ?? null,
      steps: existing?.steps ?? null,
      note: existing?.note ?? null,
      is_rest_day: nextIsRest,
      is_sick_day: nextIsSick,
      created_at: existing?.created_at ?? new Date().toISOString(),
    };

    const optimistic: HabitsOverviewData = {
      ...previous,
      protectedDates: nextProtectedDates,
      todayCheckin: selectedDate === todayIso ? updatedCheckin : previous.todayCheckin,
    };
    queryClient.setQueryData(queryKey, optimistic);
    saveHabitsSnapshot(userId, optimistic);

    if (prevCheckins) {
      const nextHist = [
        updatedCheckin,
        ...prevCheckins.history.filter((c) => c.log_date !== selectedDate),
      ].sort((a, b) => b.log_date.localeCompare(a.log_date));
      const nextCheckinsData: CheckinsOverviewData = {
        todayCheckin:
          selectedDate === todayIso ? updatedCheckin : prevCheckins.todayCheckin,
        history: nextHist,
      };
      queryClient.setQueryData(checkinsKey, nextCheckinsData);
      saveCheckinsSnapshot(userId, nextCheckinsData);
    }

    try {
      const { queued } = await upsertDailyCheckinWithOffline(userId, {
        id: checkinId,
        logDate: selectedDate,
        sleepHours: updatedCheckin.sleep_hours,
        bedTime: updatedCheckin.bed_time,
        wakeTime: updatedCheckin.wake_time,
        mood: updatedCheckin.mood,
        energy: updatedCheckin.energy,
        stress: updatedCheckin.stress,
        steps: updatedCheckin.steps,
        note: updatedCheckin.note,
        isRestDay: nextIsRest,
        isSickDay: nextIsSick,
      });
      if (!queued) {
        void queryClient.invalidateQueries({ queryKey });
        void queryClient.invalidateQueries({ queryKey: checkinsKey });
      }
    } catch {
      queryClient.setQueryData(queryKey, previous);
      saveHabitsSnapshot(userId, previous);
    } finally {
      setBusyProtection(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">Habits</h2>
          <p className="text-xs text-muted-foreground">
            {formatFriendlyDate(selectedDate, todayIso)} · Small steps count
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedDate !== todayIso ? (
            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayIso);
                const el = dateStripRef.current;
                if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
              }}
              className="min-h-[36px] rounded-full bg-primary-soft px-3 text-xs font-semibold text-brand-text hover:bg-emerald/20"
            >
              Today
            </button>
          ) : null}

          <Button
            type="button"
            size="icon"
            onClick={() => {
              setCreatePreset(null);
              setCreateOpen(true);
            }}
            aria-label="Create new habit"
            className="h-11 w-11 rounded-full fab-shadow"
          >
            <Plus className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Free-flowing Week-Aligned Horizontal Date Strip */}
      <div
        ref={dateStripRef}
        aria-label="Habit date selector"
        className="flex gap-1.5 overflow-x-auto pb-1 snap-x snap-proximity [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {stripDates.map((d) => {
          const isSelected = d === selectedDate;
          const isFuture = d > todayIso;
          const stats = stripCompletionByDate.get(d);
          const hasAnyDone = (stats?.done ?? 0) > 0;
          const isProt = protectedSet.has(d);
          const dayNum = Number(d.slice(8, 10));

          return (
            <button
              key={d}
              type="button"
              disabled={isFuture}
              onClick={() => setSelectedDate(d)}
              className={cn(
                'flex min-h-[68px] w-[calc((100%-36px)/7)] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-[16px] py-2 transition-colors disabled:opacity-45',
                isSelected
                  ? 'bg-emerald text-[#043927] shadow-xs font-bold'
                  : 'bg-card border border-border/60 text-foreground hover:bg-muted',
              )}
            >
              <span
                className={cn(
                  'text-[10px] font-medium',
                  isSelected ? 'text-[#043927]' : 'text-muted-foreground',
                )}
              >
                {getShortWeekdayLabel(d)}
              </span>
              <span className="text-sm font-bold">{dayNum}</span>
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  hasAnyDone
                    ? isSelected
                      ? 'bg-[#043927]'
                      : 'bg-emerald'
                    : isProt
                      ? 'bg-sky'
                      : 'bg-border',
                )}
              />
            </button>
          );
        })}
      </div>

      {/* Habits list */}
      {habitCards.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <Leaf className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-foreground">Build your daily rhythm</p>
            <p className="text-xs text-muted-foreground max-w-xs">
              Start with 1 or 2 easy habits like drinking water or a 10-minute walk.
            </p>
          </div>
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create first habit
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {habitCards.map(({ habit, streak, selectedLog, weekDots }) => {
            const IconComp = resolveHabitIcon(habit.icon);
            const colorStyle = resolveHabitColor(habit.color);
            const isNumeric = habit.kind === 'numeric' && habit.target_value;
            const isDone = isHabitLogCompleted(habit, selectedLog ?? undefined);
            const isProtected =
              !isDone &&
              (selectedIsProtected || selectedLog?.status === 'skipped_protected');

            const numericVal = selectedLog ? Number(selectedLog.value) : 0;
            const numericTarget = habit.target_value ?? 1;
            const numericPct = Math.min(
              100,
              Math.round((numericVal / numericTarget) * 100),
            );

            return (
              <Card key={habit.id} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Link
                      href={`/habits/${habit.id}`}
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
                        colorStyle.bg,
                        colorStyle.text,
                      )}
                      aria-label={`Open ${habit.name} details`}
                    >
                      <IconComp className="h-5 w-5" />
                    </Link>

                    <Link href={`/habits/${habit.id}`} className="min-w-0 flex-1 group">
                      <div className="flex items-center gap-1">
                        <p className="truncate text-sm font-bold text-foreground group-hover:text-brand-text">
                          {habit.name}
                        </p>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-70" />
                      </div>

                      <div className="mt-1 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-coral/15 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-coral">
                          <Flame className="h-3 w-3" />
                          {streak.currentStreak}{' '}
                          {streak.currentStreak === 1 ? 'day' : 'days'}
                        </span>

                        <div className="flex items-center gap-1" aria-hidden="true">
                          {weekDots.map((dot) => (
                            <span
                              key={dot.date}
                              className={cn(
                                'h-2 w-2 rounded-full',
                                dot.status === 'done'
                                  ? 'bg-emerald'
                                  : dot.status === 'protected'
                                    ? 'bg-sky'
                                    : dot.status === 'partial'
                                      ? 'bg-macro-carbs'
                                      : 'bg-muted',
                              )}
                            />
                          ))}
                        </div>
                      </div>
                    </Link>
                  </div>

                  {isNumeric ? (
                    <button
                      type="button"
                      onClick={() => openNumericModal(habit, selectedLog)}
                      aria-label={`Log progress for ${habit.name}`}
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-95',
                        isDone
                          ? 'border-emerald bg-emerald text-[#043927]'
                          : isProtected
                            ? 'border-sky bg-sky-soft text-sky-700 dark:text-sky'
                            : 'border-border bg-background text-muted-foreground hover:border-emerald',
                      )}
                    >
                      {isDone ? (
                        <Check className="h-5 w-5" strokeWidth={2.5} />
                      ) : isProtected ? (
                        <ShieldCheck className="h-5 w-5" />
                      ) : (
                        <Plus className="h-5 w-5" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyHabitId === habit.id}
                      onClick={() => void toggleBooleanHabit(habit, selectedLog)}
                      aria-label={
                        isDone ? `Uncheck ${habit.name}` : `Complete ${habit.name}`
                      }
                      aria-pressed={isDone}
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-95 disabled:opacity-60',
                        isDone
                          ? 'border-emerald bg-emerald text-[#043927]'
                          : isProtected
                            ? 'border-sky bg-sky-soft text-sky-700 dark:text-sky'
                            : 'border-border bg-background text-transparent hover:border-emerald',
                      )}
                    >
                      {isDone ? (
                        <Check className="h-5 w-5" strokeWidth={2.5} />
                      ) : isProtected ? (
                        <ShieldCheck className="h-5 w-5" />
                      ) : null}
                    </button>
                  )}
                </div>

                {isNumeric ? (
                  <button
                    type="button"
                    onClick={() => openNumericModal(habit, selectedLog)}
                    className="block w-full space-y-1.5 text-left"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {numericVal.toLocaleString()} / {numericTarget.toLocaleString()}
                        {habit.unit ? ` ${habit.unit}` : ''}
                      </span>
                      <span className="font-bold text-brand-text">{numericPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-emerald transition-all duration-300"
                        style={{ width: `${numericPct}%` }}
                      />
                    </div>
                  </button>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      {/* Recommended Habits Discovery Card */}
      <Card className="overflow-hidden p-0">
        <button
          type="button"
          aria-expanded={suggestionsOpen}
          onClick={() => setSuggestionsOpen((v) => !v)}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">Suggested habits</p>
              <p className="truncate text-xs text-muted-foreground">
                Tailored to {getGoalLabel(goal).toLowerCase()}, daily health &amp;
                community picks
              </p>
            </div>
          </div>
          {suggestionsOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
        </button>

        {suggestionsOpen ? (
          <div className="border-t border-border/60 px-4 py-3 space-y-3">
            <div
              role="tablist"
              aria-label="Habit suggestion categories"
              className="grid grid-cols-3 gap-1.5"
            >
              {[
                {
                  id: 'goal' as const,
                  label: 'Your goal',
                  icon: Target,
                },
                {
                  id: 'healthy' as const,
                  label: 'Healthy',
                  icon: HeartHandshake,
                },
                {
                  id: 'community' as const,
                  label: 'Community',
                  icon: Users,
                },
              ].map((tab) => {
                const TabIcon = tab.icon;
                const active = suggestionCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSuggestionCategory(tab.id)}
                    className={cn(
                      'flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-2 text-xs font-semibold transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <TabIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {suggestionError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {suggestionError}
              </p>
            ) : null}

            <div className="space-y-2">
              {activeRecommendations.map((rec) => {
                const IconComp = resolveHabitIcon(rec.template.icon);
                const colorStyle = resolveHabitColor(rec.template.color);
                const alreadyAdded = existingNameKeys.has(
                  normalizeHabitNameKey(rec.template.name),
                );
                const isAdding = addingRecId === rec.id;

                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2.5 rounded-[16px] border border-border/70 bg-background/70 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCreatePreset(rec.template);
                        setCreateOpen(true);
                      }}
                      className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                          colorStyle.bg,
                          colorStyle.text,
                        )}
                      >
                        <IconComp className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          {rec.template.name}
                        </span>
                        <span className="block text-[11px] leading-snug text-muted-foreground">
                          {rec.subtitle}
                        </span>
                      </span>
                    </button>

                    {alreadyAdded ? (
                      <span className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-primary-soft px-3 text-xs font-semibold text-brand-text">
                        <Check className="h-3.5 w-3.5" />
                        Added
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={Boolean(addingRecId)}
                        onClick={() => void quickAddRecommendation(rec)}
                        className="h-9 shrink-0 rounded-full px-3 text-xs font-bold"
                      >
                        {isAdding ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        Add
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </Card>

      {/* Rest Day & Sick Day Protection Card */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">Rest day</p>
              <p className="text-xs text-muted-foreground">
                Protects your streaks when you need a break
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={selectedIsProtected}
            aria-label="Toggle rest day protection"
            disabled={busyProtection}
            onClick={() => void toggleDayProtection('rest')}
            className={cn(
              'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60',
              selectedIsProtected ? 'bg-primary' : 'bg-muted',
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                selectedIsProtected ? 'translate-x-6' : 'translate-x-1',
              )}
            />
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Thermometer className="h-3.5 w-3.5 text-sky" />
            Feeling unwell? Sick days also preserve streaks.
          </span>
          <button
            type="button"
            disabled={busyProtection}
            onClick={() => void toggleDayProtection('sick')}
            className="font-semibold text-brand-text hover:underline disabled:opacity-50"
          >
            {data.todayCheckin?.is_sick_day && selectedDate === todayIso
              ? 'Sick day on'
              : 'Mark sick day'}
          </button>
        </div>
      </Card>

      {/* Numeric Habit Quick Entry Modal */}
      {numericHabit ? (
        <BottomSheetBackdrop
          ariaLabel={`Log ${numericHabit.name}`}
          onClose={() => setNumericHabit(null)}
        >
          <div className="w-full max-w-md rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
            <div className="mx-auto h-1 w-10 rounded-full bg-border" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {numericHabit.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Goal: {numericHabit.target_value?.toLocaleString()}{' '}
                  {numericHabit.unit ?? ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNumericHabit(null)}
                aria-label="Close numeric progress sheet"
                className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Input
                type="number"
                min="0"
                step="any"
                value={numericInput}
                onChange={(e) => setNumericInput(e.target.value)}
                aria-label="Progress value"
                className="text-lg font-bold"
              />
              {numericHabit.unit ? (
                <span className="text-sm font-semibold text-muted-foreground">
                  {numericHabit.unit}
                </span>
              ) : null}
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setNumericInput(String(numericHabit.target_value ?? 1))
                }
                className="flex-1"
              >
                Hit goal
              </Button>
              <Button
                type="button"
                onClick={() => void saveNumericHabit()}
                className="flex-1"
              >
                Save
              </Button>
            </div>
          </div>
        </BottomSheetBackdrop>
      ) : null}

      <HabitFormSheet
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setCreatePreset(null);
        }}
        userId={userId}
        preset={createPreset}
      />
    </div>
  );
}
