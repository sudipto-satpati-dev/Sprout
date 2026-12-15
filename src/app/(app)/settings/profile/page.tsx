import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EditProfileForm } from '@/features/profile/components/edit-profile-form';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Edit profile',
};

export default async function EditProfilePage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  return <EditProfileForm profile={profile} />;
}
