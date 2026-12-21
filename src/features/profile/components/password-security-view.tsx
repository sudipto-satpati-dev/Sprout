'use client';

import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PasswordInput } from '@/components/ui/password-input';
import { changePasswordSchema, resetPasswordSchema } from '@/features/auth/schemas';
import type { AuthSecurityStatus } from '@/features/auth/security';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils/cn';

interface PasswordSecurityViewProps {
  initialStatus: AuthSecurityStatus;
}

export function PasswordSecurityView({ initialStatus }: PasswordSecurityViewProps) {
  const router = useRouter();
  const [hasPassword, setHasPassword] = useState(initialStatus.hasPassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    currentPassword?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [sendingReset, setSendingReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSuccessMessage(null);
    setNeedsReauth(false);

    if (hasPassword) {
      const parsed = changePasswordSchema.safeParse({
        currentPassword,
        password: newPassword,
        confirmPassword,
      });
      if (!parsed.success) {
        const flat = parsed.error.flatten().fieldErrors;
        setFieldErrors({
          currentPassword: flat.currentPassword?.[0],
          password: flat.password?.[0],
          confirmPassword: flat.confirmPassword?.[0],
        });
        return;
      }

      if (!initialStatus.email) {
        setFormError('No email address is attached to this account.');
        return;
      }

      setSubmitting(true);
      try {
        const supabase = createClient();
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email: initialStatus.email,
          password: parsed.data.currentPassword,
        });

        if (verifyError) {
          setFieldErrors({ currentPassword: 'Current password is incorrect.' });
          setSubmitting(false);
          return;
        }

        const { error: updateError } = await supabase.auth.updateUser({
          password: parsed.data.password,
        });

        if (updateError) {
          if (/reauth/i.test(updateError.message)) {
            setNeedsReauth(true);
          }
          setFormError(updateError.message);
          setSubmitting(false);
          return;
        }

        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setSuccessMessage('Password updated successfully.');
        setSubmitting(false);
        router.refresh();
      } catch {
        setFormError('Could not update your password right now. Please try again.');
        setSubmitting(false);
      }
      return;
    }

    const parsed = resetPasswordSchema.safeParse({
      password: newPassword,
      confirmPassword,
    });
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
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        if (/reauth/i.test(error.message)) {
          setNeedsReauth(true);
        }
        setFormError(error.message);
        setSubmitting(false);
        return;
      }

      setHasPassword(true);
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage(
        'Password set! You can now log in with your email/username and password as well as Google.',
      );
      setSubmitting(false);
      router.refresh();
    } catch {
      setFormError('Could not set a password right now. Please try again.');
      setSubmitting(false);
    }
  }

  async function handleSendResetEmail() {
    if (!initialStatus.email || sendingReset) return;
    setSendingReset(true);
    setResetError(null);
    setResetSent(false);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(initialStatus.email, {
        redirectTo: `${window.location.origin}/auth/callback`,
      });
      if (error) {
        setResetError(error.message);
        setSendingReset(false);
        return;
      }
      setResetSent(true);
      setSendingReset(false);
    } catch {
      setResetError('Could not send reset email right now. Please try again.');
      setSendingReset(false);
    }
  }

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center gap-2">
        <Link
          href="/settings"
          aria-label="Back to Settings"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Password &amp; security
        </h2>
      </div>

      {/* Sign-in methods status */}
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-brand-text">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">Sign-in methods</p>
            {initialStatus.email ? (
              <p className="truncate text-xs text-muted-foreground">
                {initialStatus.email}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {initialStatus.hasGoogle ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/30 bg-primary-soft px-3 py-1 text-xs font-semibold text-brand-text">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Google linked
            </span>
          ) : null}
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
              hasPassword
                ? 'border-emerald/30 bg-primary-soft text-brand-text'
                : 'border-border bg-muted text-muted-foreground',
            )}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {hasPassword ? 'Password set' : 'No password set yet'}
          </span>
        </div>
      </Card>

      {/* Set / Change Password Form */}
      <Card className="space-y-4 p-4">
        <div>
          <h3 className="text-base font-bold text-foreground">
            {hasPassword ? 'Change password' : 'Set a password'}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {hasPassword
              ? 'Verify your current password to choose a new one.'
              : 'You signed in with Google. Set a password if you also want to log in with your email or @username.'}
          </p>
        </div>

        {formError ? (
          <div
            role="alert"
            className="rounded-[14px] border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            <p>{formError}</p>
            {needsReauth && initialStatus.email ? (
              <p className="mt-1 text-xs text-destructive/90">
                Use the email link option below to verify your account and finish updating
                your password.
              </p>
            ) : null}
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-[14px] border border-emerald/30 bg-primary-soft px-4 py-3 text-sm font-medium text-brand-text"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {hasPassword ? (
            <div>
              <label
                htmlFor="security-current-password"
                className="mb-1.5 block text-xs font-medium text-muted-foreground"
              >
                Current password
              </label>
              <PasswordInput
                id="security-current-password"
                autoComplete="current-password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.currentPassword)}
                className={cn(
                  fieldErrors.currentPassword &&
                    'border-destructive focus-visible:ring-destructive',
                )}
              />
              {fieldErrors.currentPassword ? (
                <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                  {fieldErrors.currentPassword}
                </p>
              ) : null}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="security-new-password"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              {hasPassword ? 'New password' : 'Password'}
            </label>
            <PasswordInput
              id="security-new-password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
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
          </div>

          <div>
            <label
              htmlFor="security-confirm-password"
              className="mb-1.5 block text-xs font-medium text-muted-foreground"
            >
              Confirm password
            </label>
            <PasswordInput
              id="security-confirm-password"
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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
                Saving...
              </>
            ) : hasPassword ? (
              'Update password'
            ) : (
              'Set password'
            )}
          </Button>
        </form>
      </Card>

      {/* Email Reset / Forgot Password Option */}
      {initialStatus.email ? (
        <Card className="space-y-3 p-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">
              {hasPassword ? 'Forgot your current password?' : 'Set password via email'}
            </h3>
            <p className="text-xs leading-5 text-muted-foreground">
              Send a secure password link to{' '}
              <span className="font-semibold text-foreground">{initialStatus.email}</span>
              .
            </p>
          </div>

          {resetError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {resetError}
            </p>
          ) : null}

          {resetSent ? (
            <p role="status" className="text-xs font-medium text-brand-text">
              Link sent! Check your inbox and open the link to set your password.
            </p>
          ) : null}

          <Button
            type="button"
            variant="secondary"
            disabled={sendingReset}
            onClick={handleSendResetEmail}
            className="w-full"
          >
            {sendingReset ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending email...
              </>
            ) : (
              <>
                <Mail className="h-4 w-4" />
                {hasPassword ? 'Send password reset email' : 'Send setup link to email'}
              </>
            )}
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
