import { NextResponse, type NextRequest } from 'next/server';
import { generateAndResolveRecipes } from '@/lib/ai/recipe-ai';
import { recipeSuggestRequestSchema } from '@/lib/ai/schemas';
import { getUserLocalDate } from '@/lib/nutrition';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  let rawBody: unknown = {};
  try {
    const text = await request.text();
    rawBody = text.trim() ? JSON.parse(text) : {};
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

  const parsed = recipeSuggestRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message:
            parsed.error.issues[0]?.message ?? 'Invalid recipe suggestion filters.',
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
          message: 'Please sign in to get recipe suggestions.',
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

    const todayIso = getUserLocalDate(profile?.timezone);
    const adminClient = createAdminClient();
    const result = await generateAndResolveRecipes({
      supabase,
      adminClient,
      userId: user.id,
      todayIso,
      request: parsed.data,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to generate recipe suggestions.';
    return NextResponse.json(
      {
        error: {
          code: 'RECIPE_ENGINE_FAILED',
          message,
        },
      },
      { status: 500 },
    );
  }
}
