import { z } from 'zod';
import { USERNAME_REGEX, usernameSchema } from '@/lib/nutrition';

const emailSchema = z.string().trim().email('Enter a valid email address.');

export function parseLoginIdentifier(
  raw: string,
): { kind: 'email'; value: string } | { kind: 'username'; value: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withoutLeadingAt = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (trimmed.includes('@') && !trimmed.startsWith('@')) {
    const emailResult = emailSchema.safeParse(trimmed);
    return emailResult.success
      ? { kind: 'email', value: emailResult.data.toLowerCase() }
      : null;
  }

  const normalizedUsername = withoutLeadingAt.toLowerCase();
  return USERNAME_REGEX.test(normalizedUsername)
    ? { kind: 'username', value: normalizedUsername }
    : null;
}

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Enter your email or username.')
    .refine((value) => parseLoginIdentifier(value) !== null, {
      message: 'Enter a valid email address or username (3–20 letters, numbers, or _).',
    }),
  password: z.string().min(1, 'Enter your password.'),
});

export const signupSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
  username: usernameSchema,
  acceptTerms: z.boolean().refine((value) => value === true, {
    message: 'Please agree to the Terms and Privacy Policy to continue.',
  }),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type SignupValues = z.infer<typeof signupSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
