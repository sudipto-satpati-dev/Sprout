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
      <main className="relative min-h-dvh w-full max-w-[430px] flex flex-col justify-between overflow-hidden bg-background">
        {/* Full-bleed branded splash artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <Image
            src="/icons/sprout-splash-screen.png"
            alt=""
            fill
            sizes="430px"
            priority
            loading="eager"
            className="object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/35 via-transparent via-45% to-background" />
          <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-background via-background/95 to-transparent" />
        </div>

        {/* Top Header: Theme toggle left, Sprout brand top-right */}
        <header className="relative z-10 flex items-center justify-between px-4 pt-5 safe-top">
          <ThemeToggle />
          <SproutBrand />
        </header>

        {/* Bottom Copy, Feature Chips & Actions over clean gradient scrim */}
        <div className="relative z-10 mt-auto flex flex-col items-center px-4 pt-24 pb-10 text-center safe-bottom">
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
            className="mb-5 w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]"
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

          <footer className="flex w-full flex-col items-center gap-1.5">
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
        </div>
      </main>
    </div>
  );
}
