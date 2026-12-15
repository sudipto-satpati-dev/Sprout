'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { Button } from '@/components/ui/button';
import {
  formatMonthYear,
  getMonthGridDates,
  parseYearMonthFromIso,
} from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

interface CalendarSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDate: string;
  todayIso: string;
  onSelectDate: (isoDate: string) => void;
  maxDate?: string;
}

export function CalendarSheet(props: CalendarSheetProps) {
  if (!props.open) return null;
  return <CalendarSheetContent {...props} />;
}

function CalendarSheetContent({
  onOpenChange,
  selectedDate,
  todayIso,
  onSelectDate,
  maxDate,
}: CalendarSheetProps) {
  const initialYm = parseYearMonthFromIso(selectedDate);
  const [viewYear, setViewYear] = useState(initialYm.year);
  const [viewMonth, setViewMonth] = useState(initialYm.month);

  const gridDates = useMemo(
    () => getMonthGridDates(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  function shiftMonth(delta: number) {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  }

  function handlePickDate(iso: string) {
    onSelectDate(iso);
    onOpenChange(false);
  }

  return (
    <BottomSheetBackdrop ariaLabel="Choose a date" onClose={() => onOpenChange(false)}>
      <div className="w-full max-w-md rounded-t-[24px] border-t border-border bg-card px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-border" />

        {/* Title Row */}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-foreground">
            Choose date
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close calendar"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between rounded-full bg-muted/60 px-1.5 py-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-card"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-foreground">
            {formatMonthYear(viewYear, viewMonth)}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-card"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_HEADERS.map((label, idx) => (
            <span
              key={idx}
              className="py-1 text-[11px] font-semibold uppercase text-muted-foreground"
            >
              {label}
            </span>
          ))}
        </div>

        {/* Day Grid */}
        <div className="grid grid-cols-7 gap-1">
          {gridDates.map(({ date, inMonth }) => {
            const isSelected = date === selectedDate;
            const isToday = date === todayIso;
            const disabled = Boolean(maxDate && date > maxDate);
            const dayNum = Number.parseInt(date.slice(8, 10), 10);

            return (
              <button
                key={date}
                type="button"
                disabled={disabled}
                onClick={() => handlePickDate(date)}
                aria-label={`Select ${date}`}
                aria-pressed={isSelected}
                className={cn(
                  'flex h-11 w-full items-center justify-center rounded-[14px] text-sm transition-all active:scale-95 disabled:opacity-30 disabled:pointer-events-none',
                  isSelected
                    ? 'bg-emerald text-[#043927] font-bold shadow-xs'
                    : isToday
                      ? 'border border-emerald/50 bg-primary-soft text-brand-text font-bold'
                      : inMonth
                        ? 'text-foreground font-medium hover:bg-muted'
                        : 'text-muted-foreground/45 hover:bg-muted/50',
                )}
              >
                {dayNum}
              </button>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2 pt-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => handlePickDate(todayIso)}
          >
            Jump to Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </div>
      </div>
    </BottomSheetBackdrop>
  );
}
