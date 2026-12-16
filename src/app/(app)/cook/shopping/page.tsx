import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ShoppingListView } from '@/features/cook/components/shopping-list-view';
import { getShoppingListServer } from '@/features/cook/server-queries';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shopping list',
};

export default async function ShoppingPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  const initialItems = await getShoppingListServer(profile.id);

  return <ShoppingListView userId={profile.id} initialItems={initialItems} />;
}
