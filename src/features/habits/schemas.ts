import { z } from 'zod';
import { isoDateSchema } from '@/features/food/log-schemas';

export const HABIT_ICONS = [
  'check',
  'droplets',
  'footprints',
  'moon',
  'heart',
  'dumbbell',
  'leaf',
  'sun',
  'book',
  'flame',
] as const;

export const HABIT_COLORS = ['green', 'sky', 'indigo', 'amber', 'coral', 'teal'] as const;

export const HABIT_STATUSES = ['done', 'skipped_protected', 'missed'] as const;

export const habitScheduleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({
    type: z.literal('weekdays'),
    days: z
      .array(z.number().int().min(1).max(7))
      .min(1, 'Pick at least one day of the week.'),
  }),
  z.object({
    type: z.literal('weekly_count'),
    count: z.number().int().min(1).max(7),
  }),
]);

export const habitFormSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z
      .string()
      .trim()
      .min(1, 'Habit name is required.')
      .max(80, 'Habit name must be 80 characters or less.'),
    icon: z.enum(HABIT_ICONS),
    color: z.enum(HABIT_COLORS),
    kind: z.enum(['boolean', 'numeric']),
    targetValue: z
      .number()
      .positive('Target must be greater than 0.')
      .max(1_000_000)
      .nullable(),
    unit: z.string().trim().max(24, 'Unit must be 24 characters or less.').nullable(),
    schedule: habitScheduleSchema,
    reminderTime: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM time format.')
      .nullable(),
  })
  .refine(
    (data) =>
      data.kind === 'boolean' || (data.targetValue !== null && data.targetValue > 0),
    {
      message: 'Enter a target number for numeric habits.',
      path: ['targetValue'],
    },
  );

export const habitLogMutationSchema = z.object({
  id: z.string().uuid(),
  habitId: z.string().uuid(),
  logDate: isoDateSchema,
  value: z.number().min(0).max(1_000_000),
  status: z.enum(HABIT_STATUSES),
});

export type HabitIconName = (typeof HABIT_ICONS)[number];
export type HabitColorName = (typeof HABIT_COLORS)[number];
export type HabitFormInput = z.infer<typeof habitFormSchema>;
export type HabitLogMutationInput = z.infer<typeof habitLogMutationSchema>;
