import 'server-only';

import { cache } from 'react';
import { parseClientEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/types';

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = parseClientEnv();
  if (!NEXT_PUBLIC_SUPABASE_URL || !NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  return data;
});
