'use client';

import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronRight,
  Download,
  Droplets,
  Dumbbell,
  HelpCircle,
  KeyRound,
  Menu,
  Scale,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Users,
  Utensils,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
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
];

type MorePrimaryTile = {
  href: string;
  label: string;
  subtitle: string;
  icon: LucideIcon;
  accentClass: string;
};

const PRIMARY_MORE_TILES: MorePrimaryTile[] = [
  {
    href: '/body',
    label: 'Weight & Body',
    subtitle: 'Trend & photos',
    icon: Scale,
    accentClass: 'bg-macro-protein/15 text-macro-protein',
  },
  {
    href: '/habits',
    label: 'Habits',
    subtitle: 'Streaks & heatmaps',
    icon: CheckCircle2,
    accentClass: 'bg-primary-soft text-brand-text',
  },
  {
    href: '/groups',
    label: 'Groups',
    subtitle: 'Friends & boards',
    icon: Users,
    accentClass: 'bg-coral/15 text-coral',
  },
  {
    href: '/review',
    label: 'Weekly Review',
    subtitle: 'Trends & insights',
    icon: BarChart3,
    accentClass: 'bg-macro-carbs/15 text-macro-carbs',
  },
  {
    href: '/water',
    label: 'Water',
    subtitle: 'Daily hydration',
    icon: Droplets,
    accentClass: 'bg-sky-soft text-sky',
  },
  {
    href: '/food/database',
    label: 'Food Database',
    subtitle: 'Staples & custom',
    icon: BookOpen,
    accentClass: 'bg-macro-fiber/15 text-macro-fiber',
  },
];

type MoreSecondaryItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

const EXPANDABLE_SETTINGS_ITEMS: MoreSecondaryItem[] = [
  { href: '/notifications', label: 'Notifications', icon: Bell },
  { href: '/settings/goals', label: 'Goals & targets', icon: Target },
  { href: '/settings/reminders', label: 'Reminders', icon: Bell },
  { href: '/settings/sharing', label: 'Privacy & sharing', icon: Shield },
  { href: '/settings/security', label: 'Password & security', icon: KeyRound },
  { href: '/settings/preferences', label: 'Units & theme', icon: SlidersHorizontal },
  { href: '/settings/data', label: 'Export & account', icon: Download },
  { href: '/settings', label: 'All settings', icon: Settings },
  { href: '/help', label: 'Help & guidance', icon: HelpCircle },
];

const MORE_ROUTE_PREFIXES = [
  '/body',
  '/habits',
  '/groups',
  '/review',
  '/water',
  '/food/database',
  '/notifications',
  '/settings',
  '/help',
  '/admin',
];

interface BottomNavProps {
  isAdmin?: boolean;
}

function getBottomTabClass(active: boolean): string {
  return cn(
    'relative flex min-h-[46px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-transparent px-3.5 py-1.5 transition-all duration-200 ease-out active:scale-95',
    active
      ? 'glass-nav-pill-active text-brand-text font-semibold'
      : 'text-muted-foreground font-medium hover:bg-foreground/[0.04] hover:text-foreground',
  );
}

export function BottomNav({ isAdmin = false }: BottomNavProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);

  const isMoreRouteActive = MORE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  // Escape key closes drawer
  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const secondaryItems = isAdmin
    ? [
        ...EXPANDABLE_SETTINGS_ITEMS,
        { href: '/admin', label: 'Admin food review', icon: ShieldCheck },
      ]
    : EXPANDABLE_SETTINGS_ITEMS;

  return (
    <>
      {/* Backdrop + Sleek Animated Expandable Menu Drawer */}
      <div
        aria-hidden={!menuOpen}
        className={cn(
          'fixed inset-0 z-40 transition-opacity duration-200 more-menu-animate',
          menuOpen
            ? 'pointer-events-auto bg-black/40 backdrop-blur-[3px] opacity-100'
            : 'pointer-events-none opacity-0',
        )}
        onClick={() => setMenuOpen(false)}
      />

      {menuOpen ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 mx-auto max-w-md px-3 pb-1">
          <div
            id="more-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="More pages menu"
            className="pointer-events-auto max-h-[75dvh] overflow-y-auto rounded-[26px] border border-border/80 bg-card/95 p-4 shadow-2xl backdrop-blur-xl animate-sprout-menu-pop more-menu-animate"
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <div>
                <p className="text-sm font-bold tracking-tight text-foreground">
                  Explore Sprout
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Trackers, community &amp; tools
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close more menu"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-muted/80 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            {/* Staggered 2-column grid for primary off-tab pages */}
            <div className="grid grid-cols-2 gap-2">
              {PRIMARY_MORE_TILES.map((item, idx) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    style={{ animationDelay: `${idx * 30}ms` }}
                    className={cn(
                      'flex min-h-[60px] items-center gap-2.5 rounded-[18px] border p-2.5 transition-all active:scale-[0.98] animate-sprout-item-rise more-menu-animate',
                      active
                        ? 'border-emerald/50 bg-primary-soft/70'
                        : 'border-border/60 bg-background/70 hover:border-emerald/35 hover:bg-muted/60',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        item.accentClass,
                      )}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.9} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-foreground">
                        {item.label}
                      </span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {item.subtitle}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>

            {/* Smooth Expandable Accordion for Settings & Tools */}
            <div className="mt-3 rounded-[18px] border border-border/60 bg-background/60 overflow-hidden">
              <button
                type="button"
                aria-expanded={settingsExpanded}
                aria-controls="more-settings-accordion"
                onClick={() => setSettingsExpanded((prev) => !prev)}
                className="flex min-h-[46px] w-full items-center justify-between px-3.5 py-2 text-left transition-colors hover:bg-muted/50"
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted text-foreground">
                    <Settings className="h-3.5 w-3.5" strokeWidth={1.85} />
                  </span>
                  <span className="text-xs font-semibold text-foreground">
                    Settings &amp; tools
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 text-muted-foreground transition-transform duration-250 ease-out more-menu-animate',
                    settingsExpanded && 'rotate-180',
                  )}
                  strokeWidth={2}
                />
              </button>

              <div
                id="more-settings-accordion"
                className={cn(
                  'grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] more-menu-animate',
                  settingsExpanded
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0',
                )}
              >
                <div className="overflow-hidden">
                  <div className="divide-y divide-border/50 border-t border-border/50">
                    {secondaryItems.map(({ href, label, icon: Icon }) => {
                      const active = pathname === href;
                      return (
                        <Link
                          key={href}
                          href={href}
                          onClick={() => setMenuOpen(false)}
                          className={cn(
                            'flex min-h-[44px] items-center justify-between px-3.5 py-2 text-xs font-medium transition-colors hover:bg-muted/60',
                            active ? 'text-brand-text font-semibold' : 'text-foreground',
                          )}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon
                              className={cn(
                                'h-4 w-4',
                                active ? 'text-brand-text' : 'text-muted-foreground',
                              )}
                              strokeWidth={1.8}
                            />
                            <span>{label}</span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/60 bg-card safe-bottom"
      >
        <div className="mx-auto flex max-w-md items-center justify-around gap-1 px-2.5 py-1.5">
          {NAV_TABS.map(({ href, label, icon: Icon }) => {
            const isActive =
              (pathname === href || pathname.startsWith(`${href}/`)) &&
              !(href === '/food' && pathname.startsWith('/food/database'));
            const selected = isActive && !menuOpen;

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={getBottomTabClass(selected)}
              >
                <Icon
                  className={cn(
                    'h-5 w-5 shrink-0 transition-transform duration-200',
                    selected && 'scale-[1.06]',
                  )}
                  strokeWidth={selected ? 2.15 : 1.75}
                />
                <span className="text-[11px] leading-[14px] tracking-[0.01em]">
                  {label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            aria-label={menuOpen ? 'Close more menu' : 'Open more menu'}
            aria-expanded={menuOpen}
            aria-controls="more-nav-drawer"
            aria-haspopup="dialog"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={getBottomTabClass(menuOpen || isMoreRouteActive)}
          >
            <span
              className={cn(
                'relative flex h-5 w-5 items-center justify-center transition-transform duration-200',
                (menuOpen || isMoreRouteActive) && 'scale-[1.06]',
              )}
            >
              <Menu
                className={cn(
                  'h-5 w-5 transition-all duration-200',
                  menuOpen
                    ? 'scale-0 rotate-90 opacity-0'
                    : 'scale-100 rotate-0 opacity-100',
                )}
                strokeWidth={menuOpen || isMoreRouteActive ? 2.1 : 1.75}
              />
              <X
                className={cn(
                  'absolute h-5 w-5 transition-all duration-200',
                  menuOpen
                    ? 'scale-100 rotate-0 opacity-100'
                    : 'scale-0 -rotate-90 opacity-0',
                )}
                strokeWidth={2.1}
              />
            </span>
            <span className="text-[11px] leading-[14px] tracking-[0.01em]">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
