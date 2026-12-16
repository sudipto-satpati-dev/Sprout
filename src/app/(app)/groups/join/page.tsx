import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { JoinInviteCard } from '@/features/groups/components/join-invite-card';
import { getInvitePreviewServer } from '@/features/groups/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Join Group',
};

interface JoinGroupPageProps {
  searchParams: Promise<{ code?: string }>;
}

export default async function JoinGroupPage({ searchParams }: JoinGroupPageProps) {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const { code } = await searchParams;
  const cleanCode = (code ?? '').trim().toUpperCase();
  const preview = cleanCode ? await getInvitePreviewServer(cleanCode) : null;

  return <JoinInviteCard initialCode={cleanCode} preview={preview} />;
}
