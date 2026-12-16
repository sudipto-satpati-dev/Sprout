import { ArrowLeft, HeartHandshake } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SproutBrand } from '@/components/shared/sprout-brand';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Terms & Wellness Disclaimer',
};

export default function TermsPage() {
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
              <HeartHandshake className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Terms &amp; Wellness Disclaimer
              </h1>
              <p className="text-xs text-muted-foreground">Last updated: December 2026</p>
            </div>
          </div>

          <div
            role="note"
            className="rounded-[16px] border border-emerald/30 bg-primary-soft/65 p-4 text-sm leading-6 text-foreground"
          >
            <strong>Health &amp; Medical Disclaimer:</strong> Sprout provides general
            wellness tracking, nutrition estimates, and educational insights — not medical
            advice, diagnosis, or treatment. Always consult a qualified healthcare
            professional before making significant changes to your diet, calorie intake,
            or exercise routine.
          </div>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              1. Adult use &amp; safety floors
            </h2>
            <p>
              Sprout is designed for adults aged 18 and older. Suggested daily calorie
              targets observe safe baseline floors (1,200 kcal for women and 1,500 kcal
              for men/other) and are never intended to promote extreme deficits.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              2. Nutrition &amp; AI estimates
            </h2>
            <p>
              Database items come from curated open nutrition tables and user-contributed
              foods. Unrecognized items estimated with AI are explicitly labeled{' '}
              <em>AI estimate</em> and may vary by preparation method, brand, and portion
              size. Always double-check allergens on packaged foods and recipes.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-6 text-muted-foreground">
            <h2 className="text-base font-semibold text-foreground">
              3. Respectful community conduct
            </h2>
            <p>
              Friend groups and leaderboards are built for encouragement. Harassment,
              spam, or sharing misleading health claims is not permitted.
            </p>
          </section>

          <p className="pt-2 text-xs text-muted-foreground">
            See also our{' '}
            <Link
              href="/privacy"
              className="font-semibold text-brand-text hover:underline"
            >
              Privacy Policy
            </Link>
            .
          </p>
        </Card>
      </div>
    </div>
  );
}
