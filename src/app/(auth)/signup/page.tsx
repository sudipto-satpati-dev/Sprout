import type { Metadata } from 'next';
import { SignupForm } from '@/features/auth/components/signup-form';
import { isGoogleOAuthEnabled } from '@/features/auth/google-provider';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sign up',
};

export default async function SignupPage() {
  const googleEnabled = await isGoogleOAuthEnabled();
  return <SignupForm googleEnabled={googleEnabled} />;
}
