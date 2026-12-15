import { NextResponse, type NextRequest } from 'next/server';
import { resolveFoodRequestSchema } from '@/features/food/log-schemas';
import { resolveMealTextWithAI } from '@/lib/food-engine/server-resolver';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      },
      { status: 400 },
    );
  }

  const parsed = resolveFoodRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message:
            parsed.error.issues[0]?.message ?? 'Please enter a valid meal description.',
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
      {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Please sign in to resolve meals.',
        },
      },
      { status: 401 },
    );
  }

  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('timezone')
      .eq('id', user.id)
      .maybeSingle();

    const adminClient = createAdminClient();
    const resolved = await resolveMealTextWithAI({
      supabase,
      adminClient,
      userId: user.id,
      timezone: profile?.timezone ?? 'UTC',
      text: parsed.data.text,
    });

    return NextResponse.json(resolved, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to resolve meal items right now.';
    return NextResponse.json(
      {
        error: {
          code: 'RESOLVE_FAILED',
          message,
        },
      },
      { status: 500 },
    );
  }
}
