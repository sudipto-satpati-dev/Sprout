import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DataAccountView } from '@/features/profile/components/data-account-view';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Data and Account',
};

export default async function DataAccountPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  return <DataAccountView />;
}
