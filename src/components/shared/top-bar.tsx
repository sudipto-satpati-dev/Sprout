'use client';

import { useQuery } from '@tanstack/react-query';
import { Bell, User } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import {
  getUnreadNotificationsCountClient,
  notificationQueryKeys,
} from '@/features/notifications/queries';
import { cn } from '@/lib/utils/cn';

const ROUTE_TITLES: [string, { title: string; subtitle?: string }][] = [
  ['/settings/profile', { title: 'Edit profile' }],
  ['/settings/goals', { title: 'Goals & targets' }],
  ['/settings/preferences', { title: 'Units & theme' }],
  ['/settings/sharing', { title: 'Privacy & sharing' }],
  ['/settings/reminders', { title: 'Reminders' }],
  ['/settings/security', { title: 'Password & security' }],
  ['/settings/data', { title: 'Data & account' }],
  ['/settings', { title: 'Settings' }],
  ['/notifications', { title: 'Notifications' }],
  ['/help', { title: 'Help & guidance' }],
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

function getInitials(
  displayName?: string | null,
  username?: string | null,
): string | null {
  const source = (displayName?.trim() || username?.trim() || '').trim();
  if (!source) return null;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

interface TopBarProps {
  userId?: string | null;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export function TopBar({ userId, username, displayName, avatarUrl }: TopBarProps) {
  const pathname = usePathname();
  const matched = ROUTE_TITLES.find(([route]) => pathname.startsWith(route))?.[1] ?? {
    title: 'Sprout',
  };

  const { data: unreadCount = 0 } = useQuery({
    queryKey: notificationQueryKeys.unreadCount(userId ?? 'anon'),
    queryFn: () =>
      userId ? getUnreadNotificationsCountClient(userId) : Promise.resolve(0),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const isMeActive = pathname === '/me' || pathname.startsWith('/me/');
  const initials = getInitials(displayName, username);
  const profileLabel = displayName?.trim() || (username ? `@${username}` : 'My profile');

  return (
    <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur-md border-b border-border/40 safe-top">
      <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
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
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold leading-tight tracking-tight text-foreground">
              {matched.title}
            </h1>
            {matched.subtitle ? (
              <p className="truncate text-xs font-medium text-muted-foreground">
                {matched.subtitle}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          <Link
            href="/notifications"
            aria-label={
              unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
            }
            className="relative flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Bell className="h-5 w-5" strokeWidth={1.75} />
            {unreadCount > 0 ? (
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-background"
              />
            ) : null}
          </Link>

          <Link
            href="/me"
            aria-label={`Open profile (${profileLabel})`}
            aria-current={isMeActive ? 'page' : undefined}
            className="flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-95"
          >
            <span
              className={cn(
                'flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-xs font-bold transition-all',
                isMeActive
                  ? 'ring-2 ring-emerald ring-offset-2 ring-offset-background'
                  : 'ring-1 ring-border/70 hover:ring-emerald/60',
                !avatarUrl && 'bg-primary-soft text-brand-text',
              )}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={profileLabel}
                  className="h-full w-full object-cover"
                />
              ) : initials ? (
                initials
              ) : (
                <User className="h-4 w-4" strokeWidth={1.9} />
              )}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
