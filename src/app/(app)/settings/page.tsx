import {
  Bell,
  ChevronRight,
  Download,
  KeyRound,
  Shield,
  SlidersHorizontal,
  Target,
  User,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Settings',
};

const SETTINGS_LINKS = [
  {
    href: '/settings/profile',
    title: 'Edit profile',
    subtitle: 'Display name, @username, diet, timezone',
    icon: User,
  },
  {
    href: '/settings/goals',
    title: 'Goals & targets',
    subtitle: 'Calories, macros, water, hide calories',
    icon: Target,
  },
  {
    href: '/settings/reminders',
    title: 'Reminders & notifications',
    subtitle: 'Meal, water, gym, weigh-in, and push alerts',
    icon: Bell,
  },
  {
    href: '/settings/preferences',
    title: 'Units & theme',
    subtitle: 'Metric or imperial, light or dark mode',
    icon: SlidersHorizontal,
  },
  {
    href: '/settings/sharing',
    title: 'Privacy & sharing',
    subtitle: 'Control what each group can see',
    icon: Shield,
  },
  {
    href: '/settings/security',
    title: 'Password & security',
    subtitle: 'Set, change, or reset your password',
    icon: KeyRound,
  },
  {
    href: '/settings/data',
    title: 'Data & account',
    subtitle: 'Export JSON/CSV or delete account',
    icon: Download,
  },
];

export default async function SettingsPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  return (
    <div className="space-y-4">
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        {SETTINGS_LINKS.map(({ href, title, subtitle, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
                <Icon className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{title}</p>
                <p className="text-xs text-muted-foreground">{subtitle}</p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
          </Link>
        ))}
      </Card>
    </div>
  );
}
