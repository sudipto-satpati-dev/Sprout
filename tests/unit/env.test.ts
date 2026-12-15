import { describe, expect, it } from 'vitest';
import {
  getRequiredSupabaseAdminEnv,
  getRequiredSupabaseClientEnv,
  parseClientEnv,
  parseServerEnv,
} from '@/lib/env';
import { cn } from '@/lib/utils/cn';

describe('env validation', () => {
  it('allows empty build-time env values and applies safe server defaults', () => {
    const clientEnv = parseClientEnv({});
    expect(clientEnv.NEXT_PUBLIC_SUPABASE_URL).toBe('');
    expect(clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe('');

    const serverEnv = parseServerEnv({});
    expect(serverEnv.GEMINI_MODEL).toBe('gemini-2.5-flash');
    expect(serverEnv.AI_DAILY_LIMIT_PER_USER).toBe(30);
  });

  it('rejects malformed Supabase URL when provided', () => {
    expect(() =>
      parseClientEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url',
      }),
    ).toThrow();
  });

  it('requires Supabase client and admin keys when strictly requested at runtime', () => {
    expect(() => getRequiredSupabaseClientEnv({})).toThrow();
    expect(() => getRequiredSupabaseAdminEnv({})).toThrow();

    const validClient = getRequiredSupabaseClientEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
    });
    expect(validClient.NEXT_PUBLIC_SUPABASE_URL).toBe('https://example.supabase.co');

    const validAdmin = getRequiredSupabaseAdminEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    });
    expect(validAdmin.SUPABASE_SERVICE_ROLE_KEY).toBe('service-role-key');
  });
});

describe('cn utility', () => {
  it('merges conflicting Tailwind classes cleanly', () => {
    expect(cn('px-4 py-2', 'px-6')).toBe('py-2 px-6');
  });
});
