import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Download,
  FileText,
  HelpCircle,
  Shield,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Help & Guidance',
};

export default function HelpPage() {
  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center gap-2">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Help &amp; guidance
        </h2>
      </div>

      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <HelpCircle className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h3 className="text-base font-bold text-foreground">Quick answers</h3>
        </div>
        <div className="space-y-3 text-sm leading-5 text-muted-foreground">
          <div>
            <p className="font-semibold text-foreground">How does food logging work?</p>
            <p>
              Type natural phrases like &ldquo;2 rotis and 1 bowl dal&rdquo; on Add food.
              Sprout matches verified database items first and clearly marks AI
              estimates so you can adjust grams anytime.
            </p>
          </div>
          <div>
            <p className="font-semibold text-foreground">
              How do rest and sick days affect habit streaks?
            </p>
            <p>
              Marking a day as a rest day or sick day in your check-in or Habits tab
              pauses streak breaks so recovering never resets your progress.
            </p>
          </div>
          <div>
            <p className="font-semibold text-foreground">
              Who sees my weight or calories in groups?
            </p>
            <p>
              Nobody unless you turn those toggles on per group. Weight, calories, and
              progress photos start private by default.
            </p>
          </div>
        </div>
      </Card>

      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        <Link
          href="/settings/reminders"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-foreground">
            <Bell className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            Reminders &amp; push notifications
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>
        <Link
          href="/settings/data"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-foreground">
            <Download className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            Export my data or delete account
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>
        <Link
          href="/privacy"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-foreground">
            <Shield className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            Privacy Policy
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>
        <Link
          href="/terms"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-muted/50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-foreground">
            <FileText className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
            Terms &amp; Wellness Disclaimer
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
        </Link>
      </Card>

      <p className="px-2 text-center text-xs text-muted-foreground">
        Sprout gives general wellness guidance, not medical advice.
      </p>
    </div>
  );
}
