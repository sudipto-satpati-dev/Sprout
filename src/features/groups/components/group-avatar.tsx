'use client';

import { Dumbbell, Flame, Footprints, Sprout, Utensils } from 'lucide-react';
import type { GroupIcon } from '@/features/groups/schemas';
import { cn } from '@/lib/utils/cn';

const ICON_CONFIG: Record<
  GroupIcon,
  { icon: typeof Footprints; bgClass: string; textClass: string }
> = {
  run: {
    icon: Footprints,
    bgClass: 'bg-primary-soft',
    textClass: 'text-brand-text',
  },
  dumbbell: {
    icon: Dumbbell,
    bgClass: 'bg-macro-protein/15',
    textClass: 'text-macro-protein',
  },
  utensils: {
    icon: Utensils,
    bgClass: 'bg-macro-fiber/15',
    textClass: 'text-macro-fiber',
  },
  flame: {
    icon: Flame,
    bgClass: 'bg-macro-carbs/15',
    textClass: 'text-macro-carbs',
  },
  sprout: {
    icon: Sprout,
    bgClass: 'bg-primary-soft',
    textClass: 'text-brand-text',
  },
};

export function GroupIconBadge({
  icon,
  size = 'md',
  className,
}: {
  icon: GroupIcon;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const cfg = ICON_CONFIG[icon] ?? ICON_CONFIG.run;
  const Icon = cfg.icon;
  const dims =
    size === 'sm'
      ? 'h-9 w-9 rounded-full'
      : size === 'lg'
        ? 'h-12 w-12 rounded-full'
        : 'h-10 w-10 rounded-2xl';
  const iconDims = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center',
        cfg.bgClass,
        cfg.textClass,
        dims,
        className,
      )}
    >
      <Icon className={iconDims} strokeWidth={1.75} />
    </div>
  );
}

export function getInitials(displayName: string | null, username: string): string {
  const source = (displayName?.trim() || username || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function MemberAvatar({
  displayName,
  username,
  avatarUrl,
  size = 'md',
  className,
}: {
  displayName: string | null;
  username: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-14 w-14 text-base'
        : size === 'xl'
          ? 'h-16 w-16 text-lg'
          : 'h-10 w-10 text-sm';

  const label = displayName?.trim() || `@${username}`;

  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={label}
        className={cn(
          'shrink-0 rounded-full object-cover bg-muted',
          sizeClass,
          className,
        )}
      />
    );
  }

  return (
    <div
      aria-label={label}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-brand-text',
        sizeClass,
        className,
      )}
    >
      {getInitials(displayName, username)}
    </div>
  );
}
