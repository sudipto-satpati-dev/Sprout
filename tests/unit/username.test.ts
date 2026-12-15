import { describe, expect, it } from 'vitest';
import {
  deriveUsernameFromEmail,
  sanitizeUsernameBase,
  USERNAME_REGEX,
  usernameSchema,
} from '@/lib/nutrition';

describe('Username sanitization and validation', () => {
  it('sanitizes email local parts into valid base handles', () => {
    expect(sanitizeUsernameBase('Maya.Lin+dev')).toBe('maya_lin_dev');
    expect(sanitizeUsernameBase('___Alice___')).toBe('alice');
    expect(sanitizeUsernameBase('!!!')).toBe('sprout');
    expect(sanitizeUsernameBase('verylongusernameexceedingfifteenchars')).toBe(
      'verylongusernam',
    );
  });

  it('derives valid 3-20 char usernames with and without collision suffixes', () => {
    const simple = deriveUsernameFromEmail('arjun.kapoor@example.com');
    expect(simple).toBe('arjun_kapoor');
    expect(USERNAME_REGEX.test(simple)).toBe(true);

    const short = deriveUsernameFromEmail('a@b.com');
    expect(short).toBe('a00');
    expect(USERNAME_REGEX.test(short)).toBe(true);

    const collided = deriveUsernameFromEmail('arjun.kapoor@example.com', '4821');
    expect(collided).toBe('arjun_kapoor_4821');
    expect(USERNAME_REGEX.test(collided)).toBe(true);

    const longCollided = deriveUsernameFromEmail(
      'super_long_local_part_name@example.com',
      '9012',
    );
    expect(longCollided.length).toBeLessThanOrEqual(20);
    expect(USERNAME_REGEX.test(longCollided)).toBe(true);
  });

  it('validates usernames via shared Zod schema', () => {
    expect(usernameSchema.parse('  Arjun_K99  ')).toBe('arjun_k99');
    expect(() => usernameSchema.parse('ab')).toThrow();
    expect(() => usernameSchema.parse('a'.repeat(21))).toThrow();
    expect(() => usernameSchema.parse('bad-name')).toThrow();
    expect(() => usernameSchema.parse('bad.name')).toThrow();
  });
});
