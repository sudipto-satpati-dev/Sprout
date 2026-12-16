'use client';

import {
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  Flame,
  HelpCircle,
  Loader2,
  LogOut,
  Pencil,
  Scale,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Users,
  UtensilsCrossed,
  Dumbbell,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Card } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/types';

interface MeProfileHubProps {
  profile: Profile;
  currentStreak?: number;
  workoutsThisMonth?: number;
  homeMealsThisMonth?: number;
}

function getInitials(displayName: string | null, username: string): string {
  const source = (displayName?.trim() || username).trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function MeProfileHub({
  profile,
  currentStreak = 0,
  workoutsThisMonth = 0,
  homeMealsThisMonth = 0,
}: MeProfileHubProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const initials = getInitials(profile.display_name, profile.username);
  const primaryName = profile.display_name?.trim() || `@${profile.username}`;

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        setLogoutError(error.message);
        setLoggingOut(false);
        return;
      }
      setConfirmLogoutOpen(false);
      router.replace('/login');
      router.refresh();
    } catch {
      setLogoutError('Could not log out right now. Please try again.');
      setLoggingOut(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Profile Header Card */}
      <Card className="flex items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 items-center gap-3">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt={primaryName}
              className="h-14 w-14 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-soft text-lg font-bold text-brand-text">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-foreground">
              {primaryName}
            </h2>
            <p className="truncate text-sm text-muted-foreground">@{profile.username}</p>
          </div>
        </div>

        <Link
          href="/settings/profile"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-primary-soft px-4 text-sm font-semibold text-brand-text transition-all hover:bg-emerald/20 active:scale-95"
        >
          <Pencil className="h-4 w-4" strokeWidth={1.75} />
          <span>Edit</span>
        </Link>
      </Card>

      {/* Stat Cards Row */}
      <section aria-label="Activity summary" className="grid grid-cols-3 gap-3">
        <Link href="/habits" className="block">
          <Card className="flex h-full flex-col justify-between p-3.5 transition-colors hover:bg-muted/40">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-coral/15 text-coral">
              <Flame className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">
                {currentStreak} {currentStreak === 1 ? 'day' : 'days'}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                Current streak
              </p>
            </div>
          </Card>
        </Link>

        <Link href="/workouts" className="block">
          <Card className="flex h-full flex-col justify-between p-3.5 transition-colors hover:bg-muted/40">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Dumbbell className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">
                {workoutsThisMonth}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                Workouts
              </p>
            </div>
          </Card>
        </Link>

        <Link href="/cook" className="block">
          <Card className="flex h-full flex-col justify-between p-3.5 transition-colors hover:bg-muted/40">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-sky-soft text-sky">
              <UtensilsCrossed className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">
                {homeMealsThisMonth}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                Home meals
              </p>
            </div>
          </Card>
        </Link>
      </section>

      {/* Trackers & Food Database Section */}
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        <Link
          href="/body"
          className="flex min-h-[56px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 min-w-0">
            <Scale className="h-5 w-5 shrink-0 text-brand-text" strokeWidth={1.75} />
            <span className="min-w-0">
              <span className="block text-base font-medium text-foreground">
                Weight &amp; body
              </span>
              <span className="block text-xs text-muted-foreground">
                EWMA trend, measurements &amp; private photos
              </span>
            </span>
          </span>
          <ChevronRight
            className="h-5 w-5 shrink-0 text-muted-foreground"
            strokeWidth={1.75}
          />
        </Link>

        <Link
          href="/habits"
          className="flex min-h-[56px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 min-w-0">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald" strokeWidth={1.75} />
            <span className="min-w-0">
              <span className="block text-base font-medium text-foreground">
                Habits &amp; streaks
              </span>
              <span className="block text-xs text-muted-foreground">
                Daily checklist, heatmaps &amp; rest-day protection
              </span>
            </span>
          </span>
          <ChevronRight
            className="h-5 w-5 shrink-0 text-muted-foreground"
            strokeWidth={1.75}
          />
        </Link>

        <Link
          href="/food/database"
          className="flex min-h-[56px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 min-w-0">
            <BookOpen className="h-5 w-5 shrink-0 text-brand-text" strokeWidth={1.75} />
            <span className="min-w-0">
              <span className="block text-base font-medium text-foreground">
                Food database
              </span>
              <span className="block text-xs text-muted-foreground">
                Search staples, favorites &amp; custom foods
              </span>
            </span>
          </span>
          <ChevronRight
            className="h-5 w-5 shrink-0 text-muted-foreground"
            strokeWidth={1.75}
          />
        </Link>
      </Card>

      {/* Menu List Group 1 */}
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        <Link
          href="/settings/goals"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <Target className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">My goals and targets</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>

        <Link
          href="/groups"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <Users className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Groups and friends</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>

        <Link
          href="/review"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <BarChart3 className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Weekly review</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>
      </Card>

      {/* Menu List Group 2 */}
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        <Link
          href="/settings/reminders"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Reminders</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>

        <Link
          href="/settings/sharing"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Privacy and sharing</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>

        <Link
          href="/settings/preferences"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <SlidersHorizontal className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Units and theme</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>
      </Card>

      {/* Menu List Group 3 */}
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        <Link
          href="/settings/data"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <Download className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Export my data</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>

        <Link
          href="/help"
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
        >
          <span className="flex items-center gap-3">
            <HelpCircle className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            <span className="text-base text-foreground">Help and guidance</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>

        {profile.role === 'admin' ? (
          <Link
            href="/admin"
            className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
          >
            <span className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
              <span className="text-base text-foreground">Admin moderation</span>
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
          </Link>
        ) : null}

        <button
          type="button"
          disabled={loggingOut}
          onClick={() => {
            setLogoutError(null);
            setConfirmLogoutOpen(true);
          }}
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-destructive/10 active:scale-[0.99] disabled:opacity-60"
        >
          <span className="flex items-center gap-3">
            {loggingOut ? (
              <Loader2 className="h-5 w-5 animate-spin text-destructive" />
            ) : (
              <LogOut className="h-5 w-5 text-destructive" strokeWidth={1.75} />
            )}
            <span className="text-base font-medium text-destructive">
              {loggingOut ? 'Logging out...' : 'Log out'}
            </span>
          </span>
          <ChevronRight className="h-5 w-5 text-destructive/60" strokeWidth={1.75} />
        </button>
      </Card>

      {logoutError ? (
        <p role="alert" className="text-center text-xs font-medium text-destructive">
          {logoutError}
        </p>
      ) : null}

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Log out of Sprout?"
        description="Your progress is safely synced. You can sign back in anytime."
        confirmLabel="Log out"
        loadingLabel="Logging out..."
        icon="logout"
        loading={loggingOut}
        error={logoutError}
        onConfirm={handleLogout}
        onClose={() => setConfirmLogoutOpen(false)}
      />
    </div>
  );
}
