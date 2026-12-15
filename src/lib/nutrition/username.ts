import { z } from 'zod';

export const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_REGEX, 'Use 3 to 20 lowercase letters, numbers, or underscores.');

/**
 * Mirrors the Postgres sanitize_username_base() function so client/test logic
 * matches the auth.users trigger behavior.
 */
export function sanitizeUsernameBase(rawText: string): string {
  const collapsed = rawText
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 15)
    .replace(/^_+|_+$/g, '');

  return collapsed.length > 0 ? collapsed : 'sprout';
}

export function deriveUsernameFromEmail(email: string, collisionSuffix?: string): string {
  const localPart = email.split('@')[0] ?? 'sprout';
  let base = sanitizeUsernameBase(localPart);

  if (base.length < 3) {
    base = base.padEnd(3, '0');
  }

  if (!collisionSuffix) {
    return base;
  }

  const cleanSuffix = collisionSuffix.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const suffix = cleanSuffix.length > 0 ? cleanSuffix.slice(0, 4) : '1000';
  return `${base.slice(0, 15)}_${suffix}`;
}
