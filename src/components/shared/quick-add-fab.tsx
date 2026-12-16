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
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckInSheet } from '@/features/checkins/components/checkin-sheet';
import { WeightQuickLogSheet } from '@/features/today/components/weight-quick-log-sheet';
import { cn } from '@/lib/utils/cn';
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

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!showFab) return null;

  const actions = [
    {
      label: 'Log food',
      icon: Utensils,
      iconClass: 'text-brand-text',
      disabled: false,
      onClick: () => {
        setOpen(false);
        const dateParam = userContext?.todayIso ? `?date=${userContext.todayIso}` : '';
        router.push(`/food/add${dateParam}`);
      },
    },
    {
      label: 'Add water',
      icon: Droplets,
      iconClass: 'text-sky',
      disabled: false,
      onClick: () => {
        setOpen(false);
        router.push('/water');
      },
    },
    {
      label: 'Log weight',
      icon: Scale,
      iconClass: 'text-macro-protein',
      disabled: !userContext,
      onClick: () => {
        setOpen(false);
        setWeightOpen(true);
      },
    },
    {
      label: 'Start workout',
      icon: Dumbbell,
      iconClass: 'text-macro-carbs',
      disabled: false,
      onClick: () => {
        setOpen(false);
        router.push('/workouts/active');
      },
    },
    {
      label: 'Check habit',
      icon: CheckCircle2,
      iconClass: 'text-emerald',
      disabled: false,
      onClick: () => {
        setOpen(false);
        router.push('/habits');
      },
    },
    {
      label: 'Sleep & mood',
      icon: Moon,
      iconClass: 'text-brand-text',
      disabled: !userContext,
      onClick: () => {
        setOpen(false);
        setCheckinOpen(true);
      },
    },
  ];

  return (
    <>
      <div
        aria-hidden={!open}
        className={cn(
          'fixed inset-0 z-40 transition-opacity duration-200 more-menu-animate',
          open
            ? 'pointer-events-auto bg-black/40 backdrop-blur-[3px] opacity-100'
            : 'pointer-events-none opacity-0',
        )}
        onClick={() => setOpen(false)}
      />

      <div className="pointer-events-none fixed bottom-22 left-0 right-0 z-50 mx-auto max-w-md px-4 flex flex-col items-end gap-3">
        {open ? (
          <div
            id="quick-add-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Quick add menu"
            className="pointer-events-auto w-full rounded-[26px] border border-border/80 bg-card/95 p-4 shadow-2xl backdrop-blur-xl animate-sprout-menu-pop more-menu-animate"
          >
            <div className="mb-3 flex items-center justify-between px-0.5">
              <span className="text-base font-bold tracking-tight text-foreground">
                Quick add
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close quick add menu"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-muted/80 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {actions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    disabled={action.disabled}
                    onClick={action.onClick}
                    style={{ animationDelay: `${idx * 30}ms` }}
                    className="flex min-h-[68px] flex-col items-start justify-center gap-1.5 rounded-[18px] border border-border/60 bg-background/70 px-3.5 py-2.5 text-left transition-all hover:border-emerald/35 hover:bg-muted/60 active:scale-[0.98] disabled:opacity-50 animate-sprout-item-rise more-menu-animate"
                  >
                    <Icon className={cn('h-5 w-5', action.iconClass)} strokeWidth={1.9} />
                    <span className="text-sm font-semibold text-foreground">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <Button
          type="button"
          aria-label={open ? 'Close quick add menu' : 'Open quick add menu'}
          aria-expanded={open}
          aria-controls="quick-add-drawer"
          aria-haspopup="dialog"
          onClick={() => setOpen((prev) => !prev)}
          className="pointer-events-auto h-14 w-14 rounded-full bg-primary p-0 text-primary-foreground fab-shadow hover:bg-primary-pressed"
        >
          <span className="relative flex h-7 w-7 items-center justify-center">
            <Plus
              className={cn(
                'h-7 w-7 transition-all duration-200 more-menu-animate',
                open ? 'scale-0 rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100',
              )}
              strokeWidth={2}
            />
            <X
              className={cn(
                'absolute h-6 w-6 transition-all duration-200 more-menu-animate',
                open ? 'scale-100 rotate-0 opacity-100' : 'scale-0 -rotate-90 opacity-0',
              )}
              strokeWidth={2}
            />
          </span>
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
