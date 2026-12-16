import { z } from 'zod';

export const REMINDER_TYPES = [
  'water',
  'breakfast',
  'lunch',
  'dinner',
  'gym',
  'bedtime',
  'weigh_in',
  'streak_risk',
] as const;

export type ReminderType = (typeof REMINDER_TYPES)[number];

export interface ReminderPreset {
  type: ReminderType;
  label: string;
  defaultEnabled: boolean;
  defaultTimeLocal: string;
  defaultEndTimeLocal: string | null;
  defaultIntervalMinutes: number | null;
  defaultDays: number[];
}

export const REMINDER_PRESETS: ReminderPreset[] = [
  {
    type: 'water',
    label: 'Water',
    defaultEnabled: true,
    defaultTimeLocal: '08:00',
    defaultEndTimeLocal: '20:00',
    defaultIntervalMinutes: 120,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    type: 'breakfast',
    label: 'Breakfast',
    defaultEnabled: true,
    defaultTimeLocal: '08:30',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    type: 'lunch',
    label: 'Lunch',
    defaultEnabled: true,
    defaultTimeLocal: '13:00',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    type: 'dinner',
    label: 'Dinner',
    defaultEnabled: true,
    defaultTimeLocal: '19:30',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    type: 'gym',
    label: 'Gym time',
    defaultEnabled: true,
    defaultTimeLocal: '18:00',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    type: 'weigh_in',
    label: 'Weigh-in',
    defaultEnabled: true,
    defaultTimeLocal: '07:00',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 3, 5],
  },
  {
    type: 'bedtime',
    label: 'Bedtime',
    defaultEnabled: false,
    defaultTimeLocal: '22:30',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
  {
    type: 'streak_risk',
    label: 'Streak at risk',
    defaultEnabled: true,
    defaultTimeLocal: '21:00',
    defaultEndTimeLocal: null,
    defaultIntervalMinutes: null,
    defaultDays: [1, 2, 3, 4, 5, 6, 7],
  },
];

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

export const reminderSettingUpdateSchema = z.object({
  type: z.enum(REMINDER_TYPES),
  enabled: z.boolean(),
  time_local: z.string().regex(TIME_HHMM_REGEX, 'Use HH:MM time format.'),
  end_time_local: z
    .string()
    .regex(TIME_HHMM_REGEX, 'Use HH:MM time format.')
    .nullable()
    .optional()
    .default(null),
  interval_minutes: z
    .number()
    .int()
    .min(30)
    .max(720)
    .nullable()
    .optional()
    .default(null),
  days: z
    .array(z.number().int().min(1).max(7))
    .min(1, 'Choose at least one day.')
    .max(7),
});

export type ReminderSettingInput = z.infer<typeof reminderSettingUpdateSchema>;

export const pushSubscriptionPayloadSchema = z.object({
  endpoint: z.string().url('Invalid push endpoint URL.').max(2048),
  keys: z.object({
    p256dh: z.string().trim().min(1, 'Missing p256dh key.'),
    auth: z.string().trim().min(1, 'Missing auth key.'),
  }),
  userAgent: z.string().trim().max(300).optional(),
});

export type PushSubscriptionPayload = z.infer<typeof pushSubscriptionPayloadSchema>;

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().optional(),
});
