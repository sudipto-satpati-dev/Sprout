import Image from 'next/image';
import Link from 'next/link';
import { SproutBrand } from '@/components/shared/sprout-brand';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';

const FEATURE_CHIPS = [
  { label: 'Smart calorie tracking', dotClass: 'bg-emerald' },
  { label: 'Cook with what you have', dotClass: 'bg-macro-carbs' },
  { label: 'Friend groups', dotClass: 'bg-macro-protein' },
];

export function WelcomeScreen() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex justify-center">
      <main className="relative min-h-dvh w-full max-w-[430px] flex flex-col justify-between px-4 pt-5 pb-12 overflow-hidden bg-gradient-to-b from-emerald/12 via-background to-muted/40 safe-top">
        {/* Subtle ambient background glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-emerald/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/3 -left-24 h-64 w-64 rounded-full bg-emerald/10 blur-3xl"
        />

        {/* Top Header: Theme toggle left, Sprout brand top-right */}
        <header className="relative z-10 flex items-center justify-between">
          <ThemeToggle />
          <SproutBrand />
        </header>

        {/* Centerpiece Illustration & Copy */}
        <section className="relative z-10 my-auto flex flex-col items-center py-3 text-center">
          <div className="mb-4 flex h-52 w-52 items-center justify-center">
            <Image
              src="/icons/sprout-logo.png"
              alt="Sprout healthy living emblem"
              width={208}
              height={208}
              className="h-full w-full object-contain drop-shadow-sm"
              priority
            />
          </div>

          <h1 className="mb-2.5 max-w-[320px] text-[28px] font-bold leading-[36px] tracking-[-0.01em] text-foreground">
            Eat well. Move more. Stay consistent.
          </h1>
          <p className="mb-5 max-w-[310px] text-sm leading-5 text-muted-foreground">
            Track food, workouts and habits, and cook smarter with friends cheering you
            on.
          </p>

          {/* Horizontal scrolling feature chip carousel */}
          <div
            aria-label="Key features"
            className="w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]"
          >
            <div className="flex w-max items-center animate-sprout-marquee">
              {[0, 1].map((copyIndex) => (
                <div
                  key={copyIndex}
                  aria-hidden={copyIndex === 1}
                  className="flex shrink-0 items-center gap-2.5 pr-2.5"
                >
                  {FEATURE_CHIPS.map((chip) => (
                    <span
                      key={`${copyIndex}-${chip.label}`}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground shadow-2xs"
                    >
                      <span className={`h-2 w-2 rounded-full ${chip.dotClass}`} />
                      {chip.label}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Actions */}
        <footer className="relative z-10 flex w-full flex-col items-center gap-1.5 pt-2 pb-2">
          <Button asChild className="w-full fab-shadow">
            <Link href="/signup">Get started</Link>
          </Button>
          <Button asChild variant="ghost" className="w-full text-brand-text">
            <Link href="/login">I already have an account</Link>
          </Button>
          <p className="mt-0.5 px-4 text-center text-[11px] leading-4 text-muted-foreground">
            Sprout gives general wellness guidance, not medical advice.{' '}
            <Link href="/terms" className="underline hover:text-foreground">
              Terms
            </Link>{' '}
            &middot;{' '}
            <Link href="/privacy" className="underline hover:text-foreground">
              Privacy
            </Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
