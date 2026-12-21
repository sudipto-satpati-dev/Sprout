import { describe, expect, it } from 'vitest';
import {
  extractOwnedAvatarPath,
  MAX_AVATAR_INPUT_BYTES,
  validateAvatarFile,
} from '@/features/profile/avatar';
import { profileUpdateSchema } from '@/features/profile/schemas';

describe('avatar helpers', () => {
  it('accepts valid JPG, PNG, and WebP files within size limit', () => {
    expect(validateAvatarFile({ type: 'image/jpeg', size: 250_000 })).toBeNull();
    expect(validateAvatarFile({ type: 'image/png', size: 1_000_000 })).toBeNull();
    expect(validateAvatarFile({ type: 'image/webp', size: 500_000 })).toBeNull();
  });

  it('rejects unsupported MIME types, empty files, and oversized files', () => {
    expect(validateAvatarFile({ type: 'image/gif', size: 1000 })).toContain(
      'JPG, PNG, or WebP',
    );
    expect(validateAvatarFile({ type: 'image/jpeg', size: 0 })).toContain('empty');
    expect(
      validateAvatarFile({ type: 'image/png', size: MAX_AVATAR_INPUT_BYTES + 1 }),
    ).toContain('10 MB');
  });

  it('extracts owned object path from Supabase avatars public URLs only', () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const ownedUrl = `https://example.supabase.co/storage/v1/object/public/avatars/${userId}/avatar-123.jpg`;
    const otherUserUrl = `https://example.supabase.co/storage/v1/object/public/avatars/22222222-2222-4222-8222-222222222222/avatar-123.jpg`;
    const oauthUrl = 'https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c';

    expect(extractOwnedAvatarPath(ownedUrl, userId)).toBe(`${userId}/avatar-123.jpg`);
    expect(extractOwnedAvatarPath(otherUserUrl, userId)).toBeNull();
    expect(extractOwnedAvatarPath(oauthUrl, userId)).toBeNull();
    expect(extractOwnedAvatarPath(null, userId)).toBeNull();
  });
});

describe('profileUpdateSchema avatarUrl', () => {
  const base = {
    displayName: 'Alex',
    username: 'alex_fit',
    diet: 'omnivore' as const,
    timezone: 'UTC',
  };

  it('allows null, omitted, and https avatar URLs', () => {
    expect(profileUpdateSchema.safeParse(base).success).toBe(true);
    expect(profileUpdateSchema.safeParse({ ...base, avatarUrl: null }).success).toBe(
      true,
    );
    expect(
      profileUpdateSchema.safeParse({
        ...base,
        avatarUrl: 'https://example.supabase.co/storage/v1/object/public/avatars/u/a.jpg',
      }).success,
    ).toBe(true);
  });

  it('rejects non-http(s) avatar URLs', () => {
    expect(
      profileUpdateSchema.safeParse({
        ...base,
        avatarUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);
  });
});
