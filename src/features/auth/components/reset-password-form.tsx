'use client';

import { CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PasswordInput } from '@/components/ui/password-input';
import { resetPasswordSchema } from '@/features/auth/schemas';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

interface ResetPasswordFormProps {
  hasSession: boolean;
}

export function ResetPasswordForm({ hasSession }: ResetPasswordFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  if (!hasSession) {
    return (
      <div className="flex min-h-dvh flex-col justify-center px-4 py-8">
        <Card className="p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-foreground">Reset link needed</h1>
          <p className="text-sm text-muted-foreground">
            This password reset link is missing or has expired. Request a fresh link to
            continue.
          </p>
          <Button asChild className="w-full">
            <Link href="/forgot-password">Request new link</Link>
          </Button>
        </Card>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error || !data.user) {
        setFormError(error?.message ?? 'Could not update password. Please try again.');
        setSubmitting(false);
        return;
      }

      setDone(true);

      const { data: profile } = await supabase
        .from('profiles')
        .select('onboarded')
        .eq('id', data.user.id)
        .maybeSingle();

      const destination = profile?.onboarded === true ? '/today' : '/onboarding';
      setTimeout(() => {
        router.replace(destination);
        router.refresh();
      }, 900);
    } catch {
      setFormError('Something went wrong. Please try again.');
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="flex min-h-dvh flex-col justify-center px-4 py-8">
        <Card className="p-6 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <CheckCircle2 className="h-7 w-7" strokeWidth={1.75} />
          </div>
          <h1 className="text-xl font-bold text-foreground">Password updated</h1>
          <p className="text-sm text-muted-foreground">Taking you back into Sprout...</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center px-4 py-8 safe-top safe-bottom">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Choose a new password
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Use at least 8 characters to keep your account safe.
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
            htmlFor="new-password"
            className="mb-1.5 block text-sm font-semibold text-foreground"
          >
            New password
          </label>
          <PasswordInput
            id="new-password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            visible={showPassword}
            onVisibilityChange={setShowPassword}
            aria-invalid={Boolean(fieldErrors.password)}
            className={cn(
              fieldErrors.password && 'border-destructive focus-visible:ring-destructive',
            )}
          />
          {fieldErrors.password ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="confirm-password"
            className="mb-1.5 block text-sm font-semibold text-foreground"
          >
            Confirm password
          </label>
          <PasswordInput
            id="confirm-password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            visible={showPassword}
            onVisibilityChange={setShowPassword}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            className={cn(
              fieldErrors.confirmPassword &&
                'border-destructive focus-visible:ring-destructive',
            )}
          />
          {fieldErrors.confirmPassword ? (
            <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {fieldErrors.confirmPassword}
            </p>
          ) : null}
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Updating password...
            </>
          ) : (
            'Save new password'
          )}
        </Button>
      </form>
    </div>
  );
}
