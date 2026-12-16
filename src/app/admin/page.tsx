import { ShieldAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AdminModerationView } from '@/features/admin/components/admin-moderation-view';
import { getCurrentProfile } from '@/features/profile/queries';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Food Moderation',
};

export default async function AdminPage() {
  const profile = await getCurrentProfile();
  if (!profile) {
    redirect('/login');
  }

  if (profile.role !== 'admin') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4">
        <Card className="max-w-sm space-y-4 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-foreground">Admin access required</h1>
            <p className="text-sm text-muted-foreground">
              This moderation workspace is restricted to Sprout administrators.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link href="/today">Return to Today</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: queueFoods }, { data: pendingRecipes }, { data: mergeTargets }] =
    await Promise.all([
      supabase.rpc('admin_list_moderation_foods', { p_limit: 120 }),
      supabase
        .from('recipes')
        .select('id, title, cuisine, diet, kcal_per_serving, source, created_at')
        .eq('review_status', 'pending_review')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('foods')
        .select('id, name, kcal_100')
        .eq('verified', true)
        .is('merged_into', null)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

  return (
    <AdminModerationView
      initialFoods={(queueFoods ?? []).map((f) => ({
        ...f,
        kcal_100: Number(f.kcal_100),
        protein_100: Number(f.protein_100),
        carbs_100: Number(f.carbs_100),
        fat_100: Number(f.fat_100),
        fiber_100: Number(f.fiber_100),
        default_serving_g: Number(f.default_serving_g),
        confidence: f.confidence !== null ? Number(f.confidence) : null,
        usage_count: Number(f.usage_count),
        open_report_count: Number(f.open_report_count),
      }))}
      initialRecipes={(pendingRecipes ?? []).map((r) => ({
        ...r,
        kcal_per_serving: r.kcal_per_serving !== null ? Number(r.kcal_per_serving) : null,
      }))}
      initialMergeTargets={(mergeTargets ?? []).map((t) => ({
        id: t.id,
        name: t.name,
        kcal_100: Number(t.kcal_100),
      }))}
    />
  );
}
