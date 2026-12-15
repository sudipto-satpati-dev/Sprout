'use client';

import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { forgotPasswordSchema } from '@/features/auth/schemas';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError(null);
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.email?.[0] ?? 'Invalid email');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });

      if (error) {
        setFormError(error.message);
        setSubmitting(false);
        return;
      }

      setSentTo(parsed.data.email);
      setSubmitting(false);
    } catch {
      setFormError('Could not send reset email right now. Please try again.');
      setSubmitting(false);
    }
  }

  if (sentTo) {
    return (
      <div className="flex min-h-dvh flex-col justify-center px-4 py-8">
        <Card className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <MailCheck className="h-7 w-7" strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-foreground">Reset link sent</h1>
            <p className="text-sm text-muted-foreground">
              If an account exists for{' '}
              <span className="font-semibold text-foreground">{sentTo}</span>, you&apos;ll
              receive an email with a link to choose a new password.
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
    <div className="flex min-h-dvh flex-col px-4 py-4 safe-top safe-bottom">
      <header className="flex items-center justify-between pb-4 pt-1">
        <Link
          href="/login"
          aria-label="Back to log in"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
      </header>

      <main className="flex-1 pt-2">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Reset your password
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter your email and we&apos;ll send you a secure reset link.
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
              htmlFor="forgot-email"
              className="mb-1.5 block text-sm font-semibold text-foreground"
            >
              Email
            </label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(fieldError)}
              className={cn(
                fieldError && 'border-destructive focus-visible:ring-destructive',
              )}
            />
            {fieldError ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                {fieldError}
              </p>
            ) : null}
          </div>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending link...
              </>
            ) : (
              'Send reset link'
            )}
          </Button>
        </form>
      </main>
    </div>
  );
}
