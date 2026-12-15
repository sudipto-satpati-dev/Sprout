import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CreateCustomFoodForm } from '@/features/food/components/create-custom-food-form';
import { getCurrentProfile } from '@/features/profile/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Create custom food',
};

interface CustomFoodPageProps {
  searchParams: Promise<{ name?: string | string[] }>;
}

export default async function CustomFoodPage(props: CustomFoodPageProps) {
  const [profile, searchParams] = await Promise.all([
    getCurrentProfile(),
    props.searchParams,
  ]);

  if (!profile) {
    redirect('/login');
  }

  const rawName = Array.isArray(searchParams.name)
    ? searchParams.name[0]
    : searchParams.name;

  return <CreateCustomFoodForm userId={profile.id} initialName={rawName?.trim() ?? ''} />;
}
