'use client';

import {
  CheckCircle2,
  Droplets,
  Dumbbell,
  Moon,
  Plus,
  Scale,
  Utensils,
  X,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckInSheet } from '@/features/checkins/components/checkin-sheet';
import { WeightQuickLogSheet } from '@/features/today/components/weight-quick-log-sheet';
import type { UnitSystem } from '@/types';

interface QuickAddFabProps {
  userContext: {
    userId: string;
    todayIso: string;
    unitSystem: UnitSystem;
    waterTargetMl: number;
    startWeightKg: number | null;
  } | null;
}

export function QuickAddFab({ userContext }: QuickAddFabProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const [checkinOpen, setCheckinOpen] = useState(false);

  const showFab =
    pathname.startsWith('/today') ||
    pathname === '/food' ||
    pathname.startsWith('/water');

  if (!showFab) return null;

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className="pointer-events-none fixed bottom-22 left-0 right-0 z-50 mx-auto max-w-md px-4 flex flex-col items-end gap-3">
        {open ? (
          <div
            role="dialog"
            aria-label="Quick add menu"
            className="pointer-events-auto w-full rounded-[24px] border border-border bg-card p-4 shadow-2xl ambient-card"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-base font-bold text-foreground">Quick add</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close quick add menu"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  const dateParam = userContext?.todayIso
                    ? `?date=${userContext.todayIso}`
                    : '';
                  router.push(`/food/add${dateParam}`);
                }}
                className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[16px] border border-border/70 bg-background px-3.5 py-2.5 text-left hover:bg-muted transition-colors active:scale-98"
              >
                <Utensils className="h-5 w-5 text-brand-text" strokeWidth={1.9} />
                <span className="text-sm font-semibold text-foreground">Log food</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/water');
                }}
                className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[16px] border border-border/70 bg-background px-3.5 py-2.5 text-left hover:bg-muted transition-colors active:scale-98"
              >
                <Droplets className="h-5 w-5 text-sky" strokeWidth={1.9} />
                <span className="text-sm font-semibold text-foreground">Add water</span>
              </button>

              <button
                type="button"
                disabled={!userContext}
                onClick={() => {
                  setOpen(false);
                  setWeightOpen(true);
                }}
                className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[16px] border border-border/70 bg-background px-3.5 py-2.5 text-left hover:bg-muted transition-colors active:scale-98 disabled:opacity-50"
              >
                <Scale className="h-5 w-5 text-macro-protein" strokeWidth={1.9} />
                <span className="text-sm font-semibold text-foreground">Log weight</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/workouts/active');
                }}
                className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[16px] border border-border/70 bg-background px-3.5 py-2.5 text-left hover:bg-muted transition-colors active:scale-98"
              >
                <Dumbbell className="h-5 w-5 text-macro-carbs" strokeWidth={1.9} />
                <span className="text-sm font-semibold text-foreground">
                  Start workout
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/habits');
                }}
                className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[16px] border border-border/70 bg-background px-3.5 py-2.5 text-left hover:bg-muted transition-colors active:scale-98"
              >
                <CheckCircle2 className="h-5 w-5 text-emerald" strokeWidth={1.9} />
                <span className="text-sm font-semibold text-foreground">Check habit</span>
              </button>

              <button
                type="button"
                disabled={!userContext}
                onClick={() => {
                  setOpen(false);
                  setCheckinOpen(true);
                }}
                className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[16px] border border-border/70 bg-background px-3.5 py-2.5 text-left hover:bg-muted transition-colors active:scale-98 disabled:opacity-50"
              >
                <Moon className="h-5 w-5 text-brand-text" strokeWidth={1.9} />
                <span className="text-sm font-semibold text-foreground">
                  Sleep &amp; mood
                </span>
              </button>
            </div>
          </div>
        ) : null}

        <Button
          type="button"
          aria-label={open ? 'Close quick add menu' : 'Open quick add menu'}
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="pointer-events-auto h-14 w-14 rounded-full bg-primary p-0 text-primary-foreground fab-shadow hover:bg-primary-pressed"
        >
          {open ? (
            <X className="h-6 w-6" strokeWidth={2} />
          ) : (
            <Plus className="h-7 w-7" strokeWidth={2} />
          )}
        </Button>
      </div>

      {userContext ? (
        <>
          <WeightQuickLogSheet
            open={weightOpen}
            onOpenChange={setWeightOpen}
            userId={userContext.userId}
            todayIso={userContext.todayIso}
            unitSystem={userContext.unitSystem}
            initialWeightKg={userContext.startWeightKg}
          />
          <CheckInSheet
            open={checkinOpen}
            onOpenChange={setCheckinOpen}
            userId={userContext.userId}
            todayIso={userContext.todayIso}
          />
        </>
      ) : null}
    </>
  );
}
