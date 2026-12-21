import type { User } from '@supabase/supabase-js';

export interface AuthSecurityStatus {
  email: string | null;
  hasPassword: boolean;
  hasGoogle: boolean;
}

type AuthUserLike = Pick<User, 'email' | 'identities' | 'app_metadata'>;

function hasProvider(user: AuthUserLike, provider: string): boolean {
  const fromIdentities =
    user.identities?.some((identity) => identity.provider === provider) ?? false;
  const rawProviders: unknown = user.app_metadata?.providers;
  const fromMetadata =
    Array.isArray(rawProviders) &&
    rawProviders.some((item) => typeof item === 'string' && item === provider);
  const singleProvider =
    typeof user.app_metadata?.provider === 'string' &&
    user.app_metadata.provider === provider;

  return fromIdentities || fromMetadata || singleProvider;
}

/**
 * Inspects Supabase Auth user metadata/identities to detect whether the account
 * already has an email+password login alongside OAuth providers such as Google.
 */
export function getAuthSecurityStatus(user: AuthUserLike): AuthSecurityStatus {
  return {
    email: user.email ?? null,
    hasPassword: hasProvider(user, 'email'),
    hasGoogle: hasProvider(user, 'google'),
  };
}
