import 'server-only';

import { parseClientEnv } from '@/lib/env';

interface SupabaseAuthSettingsResponse {
  external?: {
    google?: boolean;
  };
}

/**
 * Checks Supabase Auth public settings to determine whether Google OAuth is
 * configured on the current project so the UI can safely disable it with a tooltip.
 */
export async function isGoogleOAuthEnabled(): Promise<boolean> {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = parseClientEnv();
  if (!NEXT_PUBLIC_SUPABASE_URL || !NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return false;
  }

  try {
    const response = await fetch(`${NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: {
        apikey: NEXT_PUBLIC_SUPABASE_ANON_KEY,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) return false;
    const data = (await response.json()) as SupabaseAuthSettingsResponse;
    return data.external?.google === true;
  } catch {
    return false;
  }
}
