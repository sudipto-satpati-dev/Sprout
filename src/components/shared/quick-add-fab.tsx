'use client';

import { CheckCircle2, Droplets, Dumbbell, Plus, Scale, Utensils, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const QUICK_ACTIONS = [
  { label: 'Log food', detail: 'Phase 3', icon: Utensils },
  { label: 'Add water', detail: 'Phase 3', icon: Droplets },
  { label: 'Log weight', detail: 'Phase 3', icon: Scale },
  { label: 'Start workout', detail: 'Phase 6', icon: Dumbbell },
  { label: 'Check habit', detail: 'Phase 5', icon: CheckCircle2 },
];

export function QuickAddFab() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const showFab = pathname.startsWith('/today') || pathname.startsWith('/food');
  if (!showFab) return null;

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className="pointer-events-none fixed bottom-22 left-0 right-0 z-50 mx-auto max-w-md px-4 flex flex-col items-end gap-3">
        {open ? (
          <div
            role="dialog"
            aria-label="Quick add menu"
            className="pointer-events-auto w-64 rounded-[20px] border border-border bg-card p-3 ambient-card"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-sm font-semibold text-foreground">Quick add</span>
              <Badge variant="outline">Shell preview</Badge>
            </div>
            <div className="space-y-1">
              {QUICK_ACTIONS.map(({ label, detail, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-[14px] px-3 py-2 text-left text-sm font-medium text-foreground hover:bg-muted transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-brand-text" strokeWidth={1.75} />
                    {label}
                  </span>
                  <span className="text-xs text-muted-foreground">{detail}</span>
                </button>
              ))}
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
    </>
  );
}
