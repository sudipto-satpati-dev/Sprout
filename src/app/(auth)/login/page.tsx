import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/components/login-form';
import { isGoogleOAuthEnabled } from '@/features/auth/google-provider';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Log in',
};

const CALLBACK_ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed:
    'Your sign-in link expired or could not be verified. Please try again.',
  missing_auth_code: 'Missing sign-in confirmation code. Please try logging in again.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [googleEnabled, resolvedParams] = await Promise.all([
    isGoogleOAuthEnabled(),
    searchParams,
  ]);

  const initialError = resolvedParams.error
    ? (CALLBACK_ERROR_MESSAGES[resolvedParams.error] ?? 'Could not complete sign-in.')
    : null;

  return <LoginForm googleEnabled={googleEnabled} initialError={initialError} />;
}
