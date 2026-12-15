import { describe, expect, it } from 'vitest';
import { loginSchema, parseLoginIdentifier } from '@/features/auth/schemas';

describe('loginSchema and identifier parsing', () => {
  it('accepts email addresses and usernames (with or without leading @)', () => {
    expect(parseLoginIdentifier('Maya.Lin@gmail.com')).toEqual({
      kind: 'email',
      value: 'maya.lin@gmail.com',
    });
    expect(parseLoginIdentifier('maya_lin')).toEqual({
      kind: 'username',
      value: 'maya_lin',
    });
    expect(parseLoginIdentifier('@Maya_Lin')).toEqual({
      kind: 'username',
      value: 'maya_lin',
    });
  });

  it('rejects invalid identifiers and empty passwords', () => {
    expect(parseLoginIdentifier('ab')).toBeNull();
    expect(parseLoginIdentifier('bad-name')).toBeNull();
    expect(parseLoginIdentifier('not-an-email@')).toBeNull();

    expect(
      loginSchema.safeParse({ identifier: '@maya_lin', password: 'secret' }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ identifier: 'maya@gmail.com', password: 'secret' }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ identifier: 'ab', password: 'secret' }).success).toBe(
      false,
    );
  });
});
