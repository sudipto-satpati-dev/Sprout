'use client';

import { ArrowLeft, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { SproutBrand } from '@/components/shared/sprout-brand';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { GoogleAuthButton } from '@/features/auth/components/google-auth-button';
import {
  UsernameField,
  type UsernameAvailabilityStatus,
} from '@/features/auth/components/username-field';
import { signupSchema } from '@/features/auth/schemas';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

interface SignupFormProps {
  googleEnabled: boolean;
}

export function SignupForm({ googleEnabled }: SignupFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [usernameStatus, setUsernameStatus] =
    useState<UsernameAvailabilityStatus>('idle');
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    username?: string;
    acceptTerms?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  const isEmailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = signupSchema.safeParse({
      email,
      password,
      username,
      acceptTerms,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
        username: flat.username?.[0],
        acceptTerms: flat.acceptTerms?.[0],
      });
      return;
    }

    if (usernameStatus === 'taken') {
      setFieldErrors({
        username: `@${parsed.data.username} is already taken. Try another one.`,
      });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      const { data: available, error: rpcError } = await supabase.rpc(
        'is_username_available',
        { p_username: parsed.data.username },
      );

      if (rpcError) {
        setFormError('Could not verify username availability. Please try again.');
        setSubmitting(false);
        return;
      }

      if (available !== true) {
        setFieldErrors({
          username: `@${parsed.data.username} is already taken. Try another one.`,
        });
        setSubmitting(false);
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            username: parsed.data.username,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        setFormError(error.message);
        setSubmitting(false);
        return;
      }

      if (data.session) {
        router.replace('/onboarding');
        router.refresh();
        return;
      }

      setConfirmationEmail(parsed.data.email);
      setSubmitting(false);
    } catch {
      setFormError('Something went wrong while creating your account. Please try again.');
      setSubmitting(false);
    }
  }

  if (confirmationEmail) {
    return (
      <div className="flex min-h-dvh flex-col justify-center px-4 py-8">
        <Card className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <MailCheck className="h-7 w-7" strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-foreground">Check your email</h1>
            <p className="text-sm text-muted-foreground">
              We sent a confirmation link to{' '}
              <span className="font-semibold text-foreground">{confirmationEmail}</span>.
              Open the link to finish setting up your Sprout plan.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link href="/login">Back to log in</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col justify-between px-4 py-4 safe-top safe-bottom">
      <div>
        <header className="flex items-center justify-between pb-2 pt-1">
          <Link
            href="/"
            aria-label="Go back"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <SproutBrand href="/" />
        </header>

        <main className="pt-2">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Create your account
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Takes less than a minute</p>
          </div>

          <GoogleAuthButton enabled={googleEnabled} />

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium text-muted-foreground">or</span>
            <div className="h-px flex-1 bg-border" />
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
                htmlFor="signup-email"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Email
              </label>
              <div className="relative flex items-center">
                <Input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={cn(
                    'pr-11',
                    isEmailLooksValid &&
                      !fieldErrors.email &&
                      'border-emerald focus-visible:ring-emerald',
                    fieldErrors.email &&
                      'border-destructive focus-visible:ring-destructive',
                  )}
                />
                {isEmailLooksValid && !fieldErrors.email ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 h-5 w-5 text-brand-text"
                  />
                ) : null}
              </div>
              {fieldErrors.email ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Password
              </label>
              <PasswordInput
                id="signup-password"
                name="password"
                autoComplete="new-password"
                placeholder="Create a password"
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
              ) : (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  At least 8 characters
                </p>
              )}
            </div>

            <UsernameField
              id="signup-username"
              value={username}
              onChange={setUsername}
              externalError={fieldErrors.username}
              onAvailabilityChange={setUsernameStatus}
            />

            <div className="pt-1">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 select-none">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="h-5 w-5 rounded border-input accent-primary cursor-pointer"
                />
                <span className="text-sm text-muted-foreground">
                  I agree to Sprout&apos;s{' '}
                  <Link
                    href="/terms"
                    className="font-semibold text-brand-text hover:underline"
                  >
                    Terms
                  </Link>{' '}
                  and{' '}
                  <Link
                    href="/privacy"
                    className="font-semibold text-brand-text hover:underline"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {fieldErrors.acceptTerms ? (
                <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                  {fieldErrors.acceptTerms}
                </p>
              ) : null}
            </div>

            <div className="pt-2">
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating account...
                  </>
                ) : (
                  'Create account'
                )}
              </Button>
            </div>
          </form>
        </main>
      </div>

      <footer className="pb-2 pt-6 text-center">
        <p className="text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-brand-text hover:underline">
            Log in
          </Link>
        </p>
      </footer>
    </div>
  );
}
