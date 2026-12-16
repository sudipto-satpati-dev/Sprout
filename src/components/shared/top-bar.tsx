'use client';

import { Bell } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';

const ROUTE_TITLES: [string, { title: string; subtitle?: string }][] = [
  ['/settings/profile', { title: 'Edit profile' }],
  ['/settings/goals', { title: 'Goals & targets' }],
  ['/settings/preferences', { title: 'Units & theme' }],
  ['/settings/sharing', { title: 'Privacy & sharing' }],
  ['/settings', { title: 'Settings' }],
  ['/today', { title: 'Today', subtitle: 'Small steps count' }],
  ['/water', { title: 'Water' }],
  ['/food/add', { title: 'Add food' }],
  ['/food/database', { title: 'Food database' }],
  ['/food/custom', { title: 'Custom food' }],
  ['/food/', { title: 'Food details' }],
  ['/food', { title: 'Food' }],
  ['/workouts/active', { title: 'Active workout' }],
  ['/workouts/exercises/', { title: 'Exercise progress' }],
  ['/workouts/exercises', { title: 'Exercises' }],
  ['/workouts/history', { title: 'Workout history' }],
  ['/workouts/summary/', { title: 'Workout summary' }],
  ['/workouts', { title: 'Workouts' }],
  ['/cook/shopping', { title: 'Shopping list' }],
  ['/cook/pantry', { title: 'Pantry' }],
  ['/cook/recipes/', { title: 'Recipe' }],
  ['/cook/mode/', { title: 'Cook mode' }],
  ['/cook', { title: 'Cook' }],
  ['/me', { title: 'Me' }],
  ['/body', { title: 'Weight & Body' }],
  ['/habits', { title: 'Habits' }],
  ['/groups/join', { title: 'Join Group' }],
  ['/groups', { title: 'Groups & Friends' }],
  ['/review', { title: 'Weekly Review' }],
];

export function TopBar() {
  const pathname = usePathname();
  const matched = ROUTE_TITLES.find(([route]) => pathname.startsWith(route))?.[1] ?? {
    title: 'Sprout',
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur-md border-b border-border/40 safe-top">
      <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <Link
            href="/today"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft p-1 shrink-0"
            aria-label="Sprout home"
          >
            <Image
              src="/icons/sprout-logo.png"
              alt="Sprout"
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
            />
          </Link>
          <div>
            <h1 className="text-lg font-bold leading-tight tracking-tight text-foreground">
              {matched.title}
            </h1>
            {matched.subtitle ? (
              <p className="text-xs font-medium text-muted-foreground">
                {matched.subtitle}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Notifications (coming in Phase 9)"
            title="Notifications arrive in Phase 9"
            className="rounded-full text-muted-foreground hover:text-foreground"
          >
            <Bell className="h-5 w-5" strokeWidth={1.75} />
          </Button>
        </div>
      </div>
    </header>
  );
}
