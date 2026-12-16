import { z } from 'zod';

const optionalUrlSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || URL.canParse(val), {
    message: 'Must be a valid URL when provided',
  })
  .optional()
  .default('');

const optionalStringSchema = z.string().trim().optional().default('');

export const clientEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optionalUrlSchema,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalStringSchema,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: optionalStringSchema,
  NEXT_PUBLIC_SENTRY_DSN: optionalUrlSchema,
});

export const serverEnvSchema = clientEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: optionalStringSchema,
  GEMINI_API_KEY: optionalStringSchema,
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  AI_DAILY_LIMIT_PER_USER: z.coerce.number().int().positive().default(30),
  VAPID_PUBLIC_KEY: optionalStringSchema,
  VAPID_PRIVATE_KEY: optionalStringSchema,
  VAPID_SUBJECT: z.string().trim().default('mailto:hello@sprout.app'),
  CRON_SECRET: optionalStringSchema,
  RESEND_API_KEY: optionalStringSchema,
  SENTRY_DSN: optionalUrlSchema,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseClientEnv(
  raw: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  },
): ClientEnv {
  return clientEnvSchema.parse(raw);
}

export function parseServerEnv(
  raw: Record<string, string | undefined> = process.env,
): ServerEnv {
  return serverEnvSchema.parse(raw);
}

const strictSupabaseClientSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is required'),
});

const strictSupabaseAdminSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY is required'),
});

export function getRequiredSupabaseClientEnv(
  raw: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
) {
  return strictSupabaseClientSchema.parse(raw);
}

export function getRequiredSupabaseAdminEnv(
  raw: Record<string, string | undefined> = process.env,
) {
  return strictSupabaseAdminSchema.parse(raw);
}
