import { ArrowLeft, Lock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SproutBrand } from '@/components/shared/sprout-brand';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground px-4 py-6 safe-top safe-bottom">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            aria-label="Back to home"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <SproutBrand href="/" />
        </header>

        <Card className="space-y-5 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Lock className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Privacy Policy
              </h1>
              <p className="text-xs text-muted-foreground">Last updated: December 2026</p>
            </div>
          </div>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              1. Data you store in Sprout
            </h2>
            <p>
              Sprout stores the account details, nutrition logs, workouts, body metrics,
              habits, pantry items, recipes, and reminder preferences you enter so the app
              can compute your daily progress and sync across devices.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              2. Private by default &amp; group sharing controls
            </h2>
            <p>
              Every personal table and progress photo bucket is protected by Row Level
              Security. Progress photos are stored privately and loaded only via
              short-lived signed links. Inside friend groups, calories, body weight, and
              photos are off by default and are never shown unless you explicitly enable
              them per group.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              3. AI processing hygiene
            </h2>
            <p>
              When you ask Sprout to parse an unknown food, suggest recipes, or generate
              weekly insights, only the minimum food, pantry, or numeric summary text is
              sent server-side to Gemini. Sprout never sends your name, email, or account
              identifiers to the model and never uses your prompts to identify you.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              4. Export &amp; permanent deletion
            </h2>
            <p>
              You can download all of your data in JSON or CSV format at any time from{' '}
              <Link
                href="/settings/data"
                className="font-semibold text-brand-text hover:underline"
              >
                Settings &rarr; Data and account
              </Link>
              , or permanently delete your account and all associated logs and uploaded
              photos.
            </p>
          </section>
        </Card>
      </div>
    </div>
  );
}
