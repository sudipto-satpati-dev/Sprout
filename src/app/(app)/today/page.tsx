import { Droplets, EyeOff, Pencil } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentProfile } from '@/features/profile/queries';
import { mlToFlOz } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Today',
};

export default async function TodayPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const greetingName = profile.display_name?.trim() || `@${profile.username}`;
  const isImperial = profile.unit_system === 'imperial';
  const waterMl = profile.water_target_ml ?? 2500;
  const waterLabel = isImperial
    ? `${mlToFlOz(waterMl)} fl oz`
    : `${(waterMl / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;

  return (
    <div className="space-y-4">
      {/* Daily Targets Card */}
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Welcome back, {greetingName}
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-foreground">
              Your daily plan
            </h2>
          </div>
          <Link
            href="/settings/goals"
            aria-label="Edit goals and targets"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary-soft px-3.5 text-xs font-semibold text-brand-text hover:bg-emerald/20"
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
            Edit
          </Link>
        </div>

        <div className="mt-4">
          {profile.hide_calories ? (
            <div className="flex items-center gap-2 rounded-[14px] bg-muted/70 px-3.5 py-3 text-sm text-muted-foreground">
              <EyeOff className="h-4 w-4 shrink-0 text-brand-text" strokeWidth={1.75} />
              <span>Calorie numbers hidden — focusing on consistency</span>
            </div>
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold tracking-tight text-foreground">
                {(profile.calorie_target ?? 2000).toLocaleString()}
              </span>
              <span className="text-sm text-muted-foreground">kcal / day</span>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2 border-t border-border/60 pt-3 text-center">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Protein</p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
              {profile.protein_target_g ?? 0} g
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Carbs</p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
              {profile.carb_target_g ?? 0} g
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Fat</p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
              {profile.fat_target_g ?? 0} g
            </p>
          </div>
          <div>
            <p className="flex items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Droplets className="h-3 w-3 text-sky" />
              Water
            </p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">{waterLabel}</p>
          </div>
        </div>
      </Card>

      <EmptyState
        title="Daily logs arrive in Phase 3"
        description="Your account and targets are ready. Food logging, water tracking, and the full Today ring come online next."
        imageSrc="/icons/sprout-logo.png"
        imageAlt="Sprout seedling logo"
        phaseLabel="Phase 1 Ready"
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Active preferences</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Badge variant="emerald">Goal: {profile.goal ?? 'maintain'}</Badge>
          <Badge variant="sky">Units: {profile.unit_system ?? 'metric'}</Badge>
          <Badge variant="outline">Diet: {profile.diet ?? 'omnivore'}</Badge>
          <Badge variant="outline">TZ: {profile.timezone}</Badge>
        </CardContent>
      </Card>
    </div>
  );
}
