'use client';

import {
  CalendarCheck2,
  ChefHat,
  Dumbbell,
  User,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils/cn';

type NavTab = {
  href: string;
  label: string;
  icon: LucideIcon;
};

const NAV_TABS: NavTab[] = [
  { href: '/today', label: 'Today', icon: CalendarCheck2 },
  { href: '/food', label: 'Food', icon: Utensils },
  { href: '/workouts', label: 'Workouts', icon: Dumbbell },
  { href: '/cook', label: 'Cook', icon: ChefHat },
  { href: '/me', label: 'Me', icon: User },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/60 bg-card/95 backdrop-blur-md safe-bottom"
    >
      <div className="mx-auto flex max-w-md items-center justify-around px-2 py-1.5">
        {NAV_TABS.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-full px-3.5 py-1.5 transition-all duration-150 active:scale-95',
                isActive
                  ? 'bg-emerald text-[#043927] font-semibold shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground font-medium',
              )}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={isActive ? 2.1 : 1.75} />
              <span className="text-[11px] leading-[14px] tracking-[0.01em]">
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
