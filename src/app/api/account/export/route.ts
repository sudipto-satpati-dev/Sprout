import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  buildUserExportCsv,
  buildUserExportJson,
  type UserExportBundle,
} from '@/lib/export/user-data';
import { createClient } from '@/lib/supabase/server';

const exportFormatSchema = z.enum(['json', 'csv']).default('json');

export async function GET(request: NextRequest) {
  const formatParam = request.nextUrl.searchParams.get('format') ?? 'json';
  const parsedFormat = exportFormatSchema.safeParse(formatParam);
  if (!parsedFormat.success) {
    return NextResponse.json(
      { error: { code: 'INVALID_FORMAT', message: 'Use format=json or format=csv.' } },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Please sign in to export data.' } },
      { status: 401 },
    );
  }

  const [
    profileRes,
    mealLogsRes,
    mealItemsRes,
    waterLogsRes,
    weightLogsRes,
    measurementsRes,
    photosRes,
    checkinsRes,
    habitsRes,
    habitLogsRes,
    templatesRes,
    workoutsRes,
    workoutSetsRes,
    pantryRes,
    recipesRes,
    recipeCooksRes,
    shoppingRes,
    remindersRes,
    notificationsRes,
    reviewsRes,
    groupMembersRes,
    friendshipsRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('meal_logs').select('*').eq('user_id', user.id),
    supabase.from('meal_log_items').select('*').eq('user_id', user.id),
    supabase.from('water_logs').select('*').eq('user_id', user.id),
    supabase.from('weight_logs').select('*').eq('user_id', user.id),
    supabase.from('body_measurements').select('*').eq('user_id', user.id),
    supabase.from('progress_photos').select('*').eq('user_id', user.id),
    supabase.from('daily_checkins').select('*').eq('user_id', user.id),
    supabase.from('habits').select('*').eq('user_id', user.id),
    supabase.from('habit_logs').select('*').eq('user_id', user.id),
    supabase.from('workout_templates').select('*').eq('user_id', user.id),
    supabase.from('workout_sessions').select('*').eq('user_id', user.id),
    supabase.from('workout_sets').select('*').eq('user_id', user.id),
    supabase.from('pantry_items').select('*').eq('user_id', user.id),
    supabase.from('recipes').select('*').eq('user_id', user.id),
    supabase.from('recipe_cooks').select('*').eq('user_id', user.id),
    supabase.from('shopping_items').select('*').eq('user_id', user.id),
    supabase.from('reminder_settings').select('*').eq('user_id', user.id),
    supabase.from('notifications').select('*').eq('user_id', user.id),
    supabase.from('weekly_reviews').select('*').eq('user_id', user.id),
    supabase.from('group_members').select('*').eq('user_id', user.id),
    supabase
      .from('friendships')
      .select('*')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
  ]);

  const exportedAt = new Date().toISOString();
  const dateStamp = exportedAt.slice(0, 10);

  const bundle: UserExportBundle = {
    exportedAt,
    userId: user.id,
    profile: (profileRes.data as Record<string, unknown> | null) ?? null,
    tables: {
      meal_logs: (mealLogsRes.data ?? []) as Record<string, unknown>[],
      meal_log_items: (mealItemsRes.data ?? []) as Record<string, unknown>[],
      water_logs: (waterLogsRes.data ?? []) as Record<string, unknown>[],
      weight_logs: (weightLogsRes.data ?? []) as Record<string, unknown>[],
      body_measurements: (measurementsRes.data ?? []) as Record<string, unknown>[],
      progress_photos: (photosRes.data ?? []) as Record<string, unknown>[],
      daily_checkins: (checkinsRes.data ?? []) as Record<string, unknown>[],
      habits: (habitsRes.data ?? []) as Record<string, unknown>[],
      habit_logs: (habitLogsRes.data ?? []) as Record<string, unknown>[],
      workout_templates: (templatesRes.data ?? []) as Record<string, unknown>[],
      workout_sessions: (workoutsRes.data ?? []) as Record<string, unknown>[],
      workout_sets: (workoutSetsRes.data ?? []) as Record<string, unknown>[],
      pantry_items: (pantryRes.data ?? []) as Record<string, unknown>[],
      recipes: (recipesRes.data ?? []) as Record<string, unknown>[],
      recipe_cooks: (recipeCooksRes.data ?? []) as Record<string, unknown>[],
      shopping_items: (shoppingRes.data ?? []) as Record<string, unknown>[],
      reminder_settings: (remindersRes.data ?? []) as Record<string, unknown>[],
      notifications: (notificationsRes.data ?? []) as Record<string, unknown>[],
      weekly_reviews: (reviewsRes.data ?? []) as Record<string, unknown>[],
      group_members: (groupMembersRes.data ?? []) as Record<string, unknown>[],
      friendships: (friendshipsRes.data ?? []) as Record<string, unknown>[],
    },
  };

  if (parsedFormat.data === 'csv') {
    const csv = buildUserExportCsv(bundle);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="sprout-export-${dateStamp}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const json = buildUserExportJson(bundle);
  return new NextResponse(json, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="sprout-export-${dateStamp}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
