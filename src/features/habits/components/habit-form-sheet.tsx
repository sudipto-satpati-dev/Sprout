'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Bell, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  HABIT_COLOR_STYLES,
  HABIT_ICON_MAP,
} from '@/features/habits/components/habit-icon';
import {
  createHabitClient,
  saveHabitsSnapshot,
  updateHabitClient,
} from '@/features/habits/queries';
import {
  HABIT_COLORS,
  HABIT_ICONS,
  habitFormSchema,
  type HabitColorName,
  type HabitFormInput,
  type HabitIconName,
} from '@/features/habits/schemas';
import type { HabitsOverviewData } from '@/features/habits/types';
import { parseHabitSchedule } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { Habit } from '@/types';

const WEEKDAY_BUTTONS = [
  { day: 1, label: 'M', name: 'Monday' },
  { day: 2, label: 'T', name: 'Tuesday' },
  { day: 3, label: 'W', name: 'Wednesday' },
  { day: 4, label: 'T', name: 'Thursday' },
  { day: 5, label: 'F', name: 'Friday' },
  { day: 6, label: 'S', name: 'Saturday' },
  { day: 7, label: 'S', name: 'Sunday' },
];

interface HabitFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  editingHabit?: Habit | null;
  preset?: HabitFormInput | null;
  onSaved?: (habit: Habit) => void;
}

export function HabitFormSheet(props: HabitFormSheetProps) {
  if (!props.open) return null;
  return <HabitFormSheetContent {...props} />;
}

function HabitFormSheetContent({
  onOpenChange,
  userId,
  editingHabit,
  preset,
  onSaved,
}: HabitFormSheetProps) {
  const queryClient = useQueryClient();
  const initialSchedule = editingHabit
    ? parseHabitSchedule(editingHabit.schedule)
    : preset
      ? preset.schedule
      : parseHabitSchedule(null);

  const [name, setName] = useState(editingHabit?.name ?? preset?.name ?? '');
  const [icon, setIcon] = useState<HabitIconName>(() => {
    const raw = editingHabit?.icon ?? preset?.icon ?? 'check';
    return HABIT_ICONS.includes(raw as HabitIconName) ? (raw as HabitIconName) : 'check';
  });
  const [color, setColor] = useState<HabitColorName>(() => {
    const raw = editingHabit?.color ?? preset?.color ?? 'green';
    return HABIT_COLORS.includes(raw as HabitColorName)
      ? (raw as HabitColorName)
      : 'green';
  });
  const [kind, setKind] = useState<'boolean' | 'numeric'>(
    (editingHabit?.kind ?? preset?.kind) === 'numeric' ? 'numeric' : 'boolean',
  );
  const [targetValue, setTargetValue] = useState<string>(
    editingHabit?.target_value
      ? String(editingHabit.target_value)
      : preset?.targetValue
        ? String(preset.targetValue)
        : '8000',
  );
  const [unit, setUnit] = useState<string>(editingHabit?.unit ?? preset?.unit ?? 'steps');
  const [scheduleType, setScheduleType] = useState<'daily' | 'weekdays' | 'weekly_count'>(
    initialSchedule.type,
  );
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>(
    initialSchedule.type === 'weekdays' ? initialSchedule.days : [1, 3, 5],
  );
  const [weeklyCount, setWeeklyCount] = useState<number>(
    initialSchedule.type === 'weekly_count' ? initialSchedule.count : 4,
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    Boolean(editingHabit?.reminder_time ?? preset?.reminderTime),
  );
  const [reminderTime, setReminderTime] = useState(
    editingHabit?.reminder_time
      ? editingHabit.reminder_time.slice(0, 5)
      : (preset?.reminderTime?.slice(0, 5) ?? '08:00'),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleWeekday(day: number) {
    setSelectedWeekdays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev; // Keep at least 1 day selected
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  async function handleSubmit() {
    if (saving) return;
    setError(null);

    const parsedNum = Number.parseFloat(targetValue);
    const schedule =
      scheduleType === 'daily'
        ? ({ type: 'daily' } as const)
        : scheduleType === 'weekdays'
          ? ({ type: 'weekdays', days: selectedWeekdays } as const)
          : ({ type: 'weekly_count', count: weeklyCount } as const);

    const candidate = {
      id: editingHabit?.id,
      name,
      icon,
      color,
      kind,
      targetValue:
        kind === 'numeric' ? (Number.isFinite(parsedNum) ? parsedNum : null) : null,
      unit: kind === 'numeric' ? unit.trim() || null : null,
      schedule,
      reminderTime: reminderEnabled ? reminderTime : null,
    };

    const validation = habitFormSchema.safeParse(candidate);
    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? 'Please check habit details.');
      return;
    }

    setSaving(true);
    try {
      const saved = editingHabit
        ? await updateHabitClient(userId, editingHabit.id, validation.data)
        : await createHabitClient(userId, validation.data);

      const queryKey = ['habits', userId];
      const prev = queryClient.getQueryData<HabitsOverviewData>(queryKey);
      if (prev) {
        const nextHabits = editingHabit
          ? prev.habits.map((h) => (h.id === saved.id ? saved : h))
          : [...prev.habits, saved];
        const nextData: HabitsOverviewData = { ...prev, habits: nextHabits };
        queryClient.setQueryData(queryKey, nextData);
        saveHabitsSnapshot(userId, nextData);
      }
      void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey: ['habit-detail', saved.id] });
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save habit. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheetBackdrop
      ariaLabel={editingHabit ? 'Edit habit' : 'Create habit'}
      onClose={() => onOpenChange(false)}
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            {editingHabit ? 'Edit habit' : 'Create habit'}
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close habit dialog"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Name */}
        <div>
          <label
            htmlFor="habit-name"
            className="mb-1.5 block text-xs font-semibold text-foreground"
          >
            Habit name
          </label>
          <Input
            id="habit-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Drink 2.5 L water, Walk 8,000 steps"
            maxLength={80}
          />
        </div>

        {/* Icon picker */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-foreground">Icon</p>
          <div className="grid grid-cols-5 gap-2">
            {HABIT_ICONS.map((iconKey) => {
              const IconComp = HABIT_ICON_MAP[iconKey];
              const active = icon === iconKey;
              return (
                <button
                  key={iconKey}
                  type="button"
                  aria-label={`Select ${iconKey} icon`}
                  aria-pressed={active}
                  onClick={() => setIcon(iconKey)}
                  className={cn(
                    'flex h-11 items-center justify-center rounded-[14px] border transition-colors',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  <IconComp className="h-5 w-5" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Color picker */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-foreground">Color</p>
          <div className="flex items-center gap-3">
            {HABIT_COLORS.map((colorKey) => {
              const style = HABIT_COLOR_STYLES[colorKey];
              const active = color === colorKey;
              return (
                <button
                  key={colorKey}
                  type="button"
                  aria-label={`Select ${colorKey} color`}
                  aria-pressed={active}
                  onClick={() => setColor(colorKey)}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-full transition-transform',
                    active
                      ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card scale-105'
                      : '',
                  )}
                >
                  <span className={cn('h-7 w-7 rounded-full', style.dot)} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Goal type */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-foreground">Goal type</p>
          <div className="grid grid-cols-2 rounded-full bg-muted p-1">
            {[
              { id: 'boolean' as const, label: 'Done' },
              { id: 'numeric' as const, label: 'Number goal' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKind(opt.id)}
                className={cn(
                  'min-h-[38px] rounded-full text-xs font-semibold transition-colors',
                  kind === opt.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {kind === 'numeric' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="habit-target"
                  className="mb-1 block text-[11px] font-medium text-muted-foreground"
                >
                  Target
                </label>
                <Input
                  id="habit-target"
                  type="number"
                  min="1"
                  step="any"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="habit-unit"
                  className="mb-1 block text-[11px] font-medium text-muted-foreground"
                >
                  Unit (optional)
                </label>
                <Input
                  id="habit-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="steps, min, pages"
                  maxLength={24}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Schedule */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-foreground">Schedule</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'daily' as const, label: 'Every day' },
              { id: 'weekdays' as const, label: 'Specific days' },
              { id: 'weekly_count' as const, label: 'X / week' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScheduleType(opt.id)}
                className={cn(
                  'min-h-[40px] rounded-full border px-2 text-xs font-semibold transition-colors',
                  scheduleType === opt.id
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:bg-muted',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {scheduleType === 'weekdays' ? (
            <div className="flex items-center justify-between gap-1 pt-1">
              {WEEKDAY_BUTTONS.map((btn) => {
                const active = selectedWeekdays.includes(btn.day);
                return (
                  <button
                    key={btn.day}
                    type="button"
                    aria-label={btn.name}
                    aria-pressed={active}
                    onClick={() => toggleWeekday(btn.day)}
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          ) : null}

          {scheduleType === 'weekly_count' ? (
            <div className="flex items-center justify-between rounded-[14px] border border-border bg-background px-4 py-2.5">
              <span className="text-xs font-medium text-foreground">
                Target days per week
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWeeklyCount((c) => Math.max(1, c - 1))}
                  aria-label="Decrease weekly count"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-sm font-bold"
                >
                  -
                </button>
                <span className="w-6 text-center text-sm font-bold text-foreground">
                  {weeklyCount}
                </span>
                <button
                  type="button"
                  onClick={() => setWeeklyCount((c) => Math.min(7, c + 1))}
                  aria-label="Increase weekly count"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-sm font-bold"
                >
                  +
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Reminder time */}
        <div className="flex items-center justify-between rounded-[14px] border border-border bg-background px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">Reminder</span>
          </div>
          <div className="flex items-center gap-2">
            {reminderEnabled ? (
              <input
                type="time"
                aria-label="Habit reminder time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground"
              />
            ) : null}
            <button
              type="button"
              role="switch"
              aria-checked={reminderEnabled}
              aria-label="Toggle habit reminder"
              onClick={() => setReminderEnabled((v) => !v)}
              className={cn(
                'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
                reminderEnabled ? 'bg-primary' : 'bg-muted',
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                  reminderEnabled ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <Button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
          className="w-full fab-shadow"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : editingHabit ? (
            'Save changes'
          ) : (
            'Create habit'
          )}
        </Button>
      </div>
    </BottomSheetBackdrop>
  );
}
