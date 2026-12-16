import { z } from 'zod';
import { CHALLENGE_METRICS, SHARE_SETTING_KEYS } from '@/lib/nutrition';

export const GROUP_ICONS = ['run', 'dumbbell', 'utensils', 'flame', 'sprout'] as const;
export type GroupIcon = (typeof GROUP_ICONS)[number];

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Group name is required')
    .max(80, 'Group name must be 80 characters or fewer'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be 300 characters or fewer')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  icon: z.enum(GROUP_ICONS).default('run'),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const joinGroupSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Enter an invite code')
    .max(24, 'Invite code is too long')
    .transform((v) => v.toUpperCase()),
});

export type JoinGroupInput = z.infer<typeof joinGroupSchema>;

export const shareSettingsSchema = z.object({
  habits: z.boolean(),
  workouts: z.boolean(),
  water: z.boolean(),
  streaks: z.boolean(),
  home_cooking: z.boolean(),
  calories: z.boolean(),
  weight: z.boolean(),
  photos: z.boolean(),
});

export type ShareSettingsInput = z.infer<typeof shareSettingsSchema>;

export const createChallengeSchema = z
  .object({
    groupId: z.string().uuid(),
    title: z
      .string()
      .trim()
      .min(1, 'Challenge title is required')
      .max(120, 'Title must be 120 characters or fewer'),
    metric: z.enum(CHALLENGE_METRICS),
    target: z.coerce
      .number()
      .finite()
      .positive('Target must be greater than 0')
      .max(1000000, 'Target is too large'),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date'),
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date'),
  })
  .refine((data) => data.endsOn >= data.startsOn, {
    message: 'End date must be on or after start date',
    path: ['endsOn'],
  });

export type CreateChallengeInput = z.infer<typeof createChallengeSchema>;

export const sendFriendRequestSchema = z.object({
  username: z
    .string()
    .transform((v) => v.trim().replace(/^@/, '').toLowerCase())
    .pipe(
      z
        .string()
        .regex(
          /^[a-z0-9_]{3,20}$/,
          'Usernames are 3–20 characters (letters, numbers, underscores)',
        ),
    ),
});

export const friendUsernameQuerySchema = z.object({
  query: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, '').toLowerCase())
    .pipe(z.string().min(1).max(20)),
});

export const reactionInputSchema = z
  .object({
    groupId: z.string().uuid().nullable().default(null),
    toUserId: z.string().uuid(),
    eventType: z.string().trim().min(1).max(60),
    eventRef: z.string().uuid().nullable().default(null),
    emoji: z.string().trim().min(1).max(16).nullable().default(null),
    message: z.string().trim().min(1).max(140).nullable().default(null),
  })
  .refine((data) => data.emoji !== null || data.message !== null, {
    message: 'Provide an emoji or a short cheer message',
  });

export type ReactionInput = z.infer<typeof reactionInputSchema>;

export const activityEventSchema = z.object({
  type: z.string().trim().min(1).max(60),
  visibilityKey: z.enum(SHARE_SETTING_KEYS),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type ActivityEventInput = z.infer<typeof activityEventSchema>;
