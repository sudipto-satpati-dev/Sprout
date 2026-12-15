import { NextResponse } from 'next/server';
import { loginSchema, parseLoginIdentifier } from '@/features/auth/schemas';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const INVALID_CREDENTIALS_MESSAGE =
  'Incorrect email/username or password. Please check and try again.';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Invalid request body.' } },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid login details.',
        },
      },
      { status: 400 },
    );
  }

  const identifier = parseLoginIdentifier(parsed.data.identifier);
  if (!identifier) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Enter a valid email address or username.',
        },
      },
      { status: 400 },
    );
  }

  let emailToSignIn: string | null = null;

  if (identifier.kind === 'email') {
    emailToSignIn = identifier.value;
  } else {
    const admin = createAdminClient();
    const { data: profileRow } = await admin
      .from('profiles')
      .select('id')
      .eq('username', identifier.value)
      .maybeSingle();

    if (profileRow?.id) {
      const { data: authUserData } = await admin.auth.admin.getUserById(profileRow.id);
      emailToSignIn = authUserData.user?.email ?? null;
    }
  }

  if (!emailToSignIn) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_CREDENTIALS',
          message: INVALID_CREDENTIALS_MESSAGE,
        },
      },
      { status: 401 },
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailToSignIn,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    const message = error?.message.toLowerCase().includes('email not confirmed')
      ? 'Please confirm your email address before logging in.'
      : INVALID_CREDENTIALS_MESSAGE;

    return NextResponse.json(
      {
        error: {
          code: 'INVALID_CREDENTIALS',
          message,
        },
      },
      { status: 401 },
    );
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('onboarded')
    .eq('id', data.user.id)
    .maybeSingle();

  const redirectTo = profile?.onboarded === true ? '/today' : '/onboarding';
  return NextResponse.json({ redirectTo });
}
