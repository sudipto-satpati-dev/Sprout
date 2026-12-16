import { NextResponse, type NextRequest } from 'next/server';
import { generateOrLoadWeeklyReview } from '@/lib/ai/insights-ai';
import { weeklyInsightsRequestSchema } from '@/lib/ai/schemas';
import { getWeekDates } from '@/lib/nutrition';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' } },
      { status: 400 },
    );
  }

  const parsed = weeklyInsightsRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Invalid week_start.',
          details: parsed.error.flatten(),
        },
      },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Please sign in to view your review.' } },
      { status: 401 },
    );
  }

  try {
    const mondayIso = getWeekDates(parsed.data.week_start)[0] ?? parsed.data.week_start;
    const { data: profile } = await supabase
      .from('profiles')
      .select('timezone')
      .eq('id', user.id)
      .maybeSingle();

    const adminClient = createAdminClient();
    const review = await generateOrLoadWeeklyReview({
      supabase,
      adminClient,
      userId: user.id,
      timezone: profile?.timezone ?? 'UTC',
      weekStart: mondayIso,
      refresh: parsed.data.refresh,
    });

    return NextResponse.json(review, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to generate weekly review.';
    return NextResponse.json(
      { error: { code: 'INSIGHTS_FAILED', message } },
      { status: 500 },
    );
  }
}
