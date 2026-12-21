import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { parseClientEnv } from '@/lib/env';
import type { Database } from '@/types/database';

const AUTH_ROUTES = new Set(['/', '/welcome', '/login', '/signup', '/forgot-password']);
const ONBOARDING_PREFIX = '/onboarding';
const PROTECTED_APP_PREFIXES = [
  '/today',
  '/food',
  '/workouts',
  '/cook',
  '/me',
  '/body',
  '/habits',
  '/groups',
  '/review',
  '/settings',
  '/notifications',
  '/help',
  '/admin',
];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function redirectWithCookies(
  targetPath: string,
  request: NextRequest,
  sourceResponse: NextResponse,
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = targetPath;
  url.search = '';

  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname, searchParams } = request.nextUrl;

  // If Supabase falls back to Site URL ('/') with auth callback params, forward to /auth/callback.
  if (
    pathname === '/' &&
    (searchParams.has('code') ||
      (searchParams.has('token_hash') && searchParams.has('type')))
  ) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = '/auth/callback';
    return NextResponse.redirect(callbackUrl);
  }

  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = parseClientEnv();
  const supabaseResponse = NextResponse.next({ request });

  if (!NEXT_PUBLIC_SUPABASE_URL || !NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return supabaseResponse;
  }

  let response = supabaseResponse;

  const supabase = createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Refresh session if expired — required for @supabase/ssr Server Components.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthRoute = AUTH_ROUTES.has(pathname);
  const isOnboardingRoute =
    pathname === ONBOARDING_PREFIX || pathname.startsWith(`${ONBOARDING_PREFIX}/`);
  const isProtectedAppRoute = matchesPrefix(pathname, PROTECTED_APP_PREFIXES);

  if (!user) {
    if (isOnboardingRoute || isProtectedAppRoute) {
      return redirectWithCookies('/login', request, response);
    }
    return response;
  }

  if (isAuthRoute || isOnboardingRoute || isProtectedAppRoute) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('onboarded')
      .eq('id', user.id)
      .maybeSingle();

    const isOnboarded = profile?.onboarded === true;

    if (isAuthRoute) {
      return redirectWithCookies(
        isOnboarded ? '/today' : '/onboarding',
        request,
        response,
      );
    }

    if (isOnboardingRoute && isOnboarded) {
      return redirectWithCookies('/today', request, response);
    }

    if (isProtectedAppRoute && !isOnboarded) {
      return redirectWithCookies('/onboarding', request, response);
    }
  }

  return response;
}
