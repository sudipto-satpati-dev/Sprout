'use client';

import { ArrowLeft, Loader2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { SproutBrand } from '@/components/shared/sprout-brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { GoogleAuthButton } from '@/features/auth/components/google-auth-button';
import { loginSchema } from '@/features/auth/schemas';
import { cn } from '@/lib/utils/cn';

interface LoginFormProps {
  googleEnabled: boolean;
  initialError?: string | null;
}

export function LoginForm({ googleEnabled, initialError }: LoginFormProps) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(initialError ?? null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        identifier: flat.identifier?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json()) as {
        redirectTo?: string;
        error?: { message?: string };
      };

      if (!response.ok || !payload.redirectTo) {
        setFormError(
          payload.error?.message ??
            'Incorrect email/username or password. Please check and try again.',
        );
        setSubmitting(false);
        return;
      }

      router.replace(payload.redirectTo);
      router.refresh();
    } catch {
      setFormError('Something went wrong. Please check your connection and try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-between px-4 py-4 safe-top safe-bottom">
      <div>
        <header className="flex items-center justify-between pb-4 pt-1">
          <Link
            href="/"
            aria-label="Go back"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <SproutBrand href="/" />
        </header>

        <main className="py-4">
          <div className="mb-6 flex justify-center">
            <div className="flex h-28 w-28 items-center justify-center rounded-full border border-border/50 bg-card p-2 ambient-card">
              <Image
                src="/icons/sprout-logo.png"
                alt="Sprout emblem"
                width={96}
                height={96}
                className="h-full w-full object-contain"
              />
            </div>
          </div>

          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Small steps count. Let&apos;s pick up where you left off.
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="mb-4 rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
            >
              {formError}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                Email or username
              </label>
              <Input
                id="login-identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="you@gmail.com or @username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                aria-invalid={Boolean(fieldErrors.identifier)}
                className={cn(
                  fieldErrors.identifier &&
                    'border-destructive focus-visible:ring-destructive',
                )}
              />
              {fieldErrors.identifier ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                  {fieldErrors.identifier}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-semibold text-foreground"
              >
                Password
              </label>
              <PasswordInput
                id="login-password"
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                className={cn(
                  fieldErrors.password &&
                    'border-destructive focus-visible:ring-destructive',
                )}
              />
              {fieldErrors.password ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                  {fieldErrors.password}
                </p>
              ) : null}

              <div className="mt-2 flex justify-end">
                <Link
                  href="/forgot-password"
                  className="inline-flex min-h-[44px] items-center px-1 text-sm font-semibold text-brand-text hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Logging in...
                </>
              ) : (
                'Log in'
              )}
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-sm text-muted-foreground">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <GoogleAuthButton enabled={googleEnabled} />
        </main>
      </div>

      <footer className="pb-2 pt-4 text-center">
        <p className="text-sm text-muted-foreground">
          New here?{' '}
          <Link href="/signup" className="font-semibold text-brand-text hover:underline">
            Create an account
          </Link>
        </p>
      </footer>
    </div>
  );
}
