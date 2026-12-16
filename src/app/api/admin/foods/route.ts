import { NextResponse, type NextRequest } from 'next/server';
import { adminModerationActionSchema } from '@/features/admin/schemas';
import { createClient } from '@/lib/supabase/server';

async function requireAdminUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, isAdmin: false, status: 401 as const };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.role !== 'admin') {
    return { supabase, user, isAdmin: false, status: 403 as const };
  }

  return { supabase, user, isAdmin: true, status: 200 as const };
}

export async function GET(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.isAdmin) {
    return NextResponse.json(
      {
        error: {
          code: auth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
          message:
            auth.status === 401
              ? 'Please sign in first.'
              : 'Admin permissions required.',
        },
      },
      { status: auth.status },
    );
  }

  const mergeSearch = request.nextUrl.searchParams.get('merge_q')?.trim() ?? '';

  const [{ data: queueFoods, error: queueErr }, { data: pendingRecipes }, verifiedRes] =
    await Promise.all([
      auth.supabase.rpc('admin_list_moderation_foods', { p_limit: 120 }),
      auth.supabase
        .from('recipes')
        .select('id, title, cuisine, diet, kcal_per_serving, source, created_at')
        .eq('review_status', 'pending_review')
        .order('created_at', { ascending: false })
        .limit(50),
      mergeSearch.length >= 2
        ? auth.supabase.rpc('search_foods', { q: mergeSearch, lim: 15 })
        : auth.supabase
            .from('foods')
            .select('id, name, kcal_100')
            .eq('verified', true)
            .is('merged_into', null)
            .order('created_at', { ascending: false })
            .limit(20),
    ]);

  if (queueErr) {
    return NextResponse.json(
      { error: { code: 'ADMIN_QUERY_FAILED', message: queueErr.message } },
      { status: 500 },
    );
  }

  const mergeTargets = (verifiedRes.data ?? [])
    .filter((f) => !('verified' in f) || f.verified === true)
    .map((f) => ({
      id: f.id,
      name: f.name,
      kcal_100: Number(f.kcal_100),
    }));

  return NextResponse.json({
    foods: queueFoods ?? [],
    recipes: pendingRecipes ?? [],
    mergeTargets,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminUser();
  if (!auth.isAdmin) {
    return NextResponse.json(
      {
        error: {
          code: auth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
          message:
            auth.status === 401
              ? 'Please sign in first.'
              : 'Admin permissions required.',
        },
      },
      { status: auth.status },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } },
      { status: 400 },
    );
  }

  const parsed = adminModerationActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Invalid moderation payload.',
          details: parsed.error.flatten(),
        },
      },
      { status: 400 },
    );
  }

  const action = parsed.data;

  if (action.action === 'verify') {
    const { error } = await auth.supabase
      .from('foods')
      .update({
        name: action.name,
        cuisine: action.cuisine || null,
        kcal_100: action.kcal_100,
        protein_100: action.protein_100,
        carbs_100: action.carbs_100,
        fat_100: action.fat_100,
        fiber_100: action.fiber_100,
        default_serving_g: action.default_serving_g,
        default_serving_label: action.default_serving_label,
        verified: true,
      })
      .eq('id', action.foodId);

    if (error) {
      return NextResponse.json(
        { error: { code: 'VERIFY_FAILED', message: error.message } },
        { status: 500 },
      );
    }

    await auth.supabase
      .from('food_reports')
      .update({ status: 'resolved' })
      .eq('food_id', action.foodId)
      .eq('status', 'open');

    return NextResponse.json({ ok: true, action: 'verify' });
  }

  if (action.action === 'merge') {
    const { error } = await auth.supabase.rpc('admin_merge_food', {
      p_source_id: action.sourceId,
      p_target_id: action.targetId,
    });

    if (error) {
      return NextResponse.json(
        { error: { code: 'MERGE_FAILED', message: error.message } },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true, action: 'merge' });
  }

  if (action.action === 'reject') {
    const { data: food } = await auth.supabase
      .from('foods')
      .select('id, source, verified')
      .eq('id', action.foodId)
      .maybeSingle();

    if (!food) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Food not found.' } },
        { status: 404 },
      );
    }

    if (!food.verified && (food.source === 'ai' || food.source === 'user')) {
      const { error } = await auth.supabase
        .from('foods')
        .delete()
        .eq('id', action.foodId);
      if (error) {
        return NextResponse.json(
          { error: { code: 'REJECT_FAILED', message: error.message } },
          { status: 500 },
        );
      }
    } else {
      await auth.supabase
        .from('food_reports')
        .update({ status: 'dismissed' })
        .eq('food_id', action.foodId)
        .eq('status', 'open');
    }

    return NextResponse.json({ ok: true, action: 'reject' });
  }

  if (action.action === 'review_recipe') {
    const isApprove = action.decision === 'approve';
    const { error } = await auth.supabase
      .from('recipes')
      .update({
        verified: isApprove,
        is_public: isApprove,
        review_status: isApprove ? 'approved' : 'rejected',
      })
      .eq('id', action.recipeId);

    if (error) {
      return NextResponse.json(
        { error: { code: 'RECIPE_REVIEW_FAILED', message: error.message } },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, action: 'review_recipe' });
  }

  return NextResponse.json({ ok: true });
}
