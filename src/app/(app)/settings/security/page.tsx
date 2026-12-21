import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthSecurityStatus } from '@/features/auth/security';
import { PasswordSecurityView } from '@/features/profile/components/password-security-view';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Password & security',
};

export default async function SecuritySettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  return <PasswordSecurityView initialStatus={getAuthSecurityStatus(user)} />;
}
