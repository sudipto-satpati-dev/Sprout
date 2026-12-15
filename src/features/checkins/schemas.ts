import { z } from 'zod';
import { isoDateSchema } from '@/features/food/log-schemas';

export const dailyCheckinSchema = z.object({
  id: z.string().uuid(),
  logDate: isoDateSchema,
  sleepHours: z.number().min(0).max(24).nullable(),
  bedTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .nullable(),
  wakeTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .nullable(),
  mood: z.number().int().min(1).max(5).nullable(),
  energy: z.number().int().min(1).max(5).nullable(),
  stress: z.number().int().min(1).max(5).nullable(),
  steps: z.number().int().min(0).max(200_000).nullable(),
  note: z.string().trim().max(400, 'Note must be 400 characters or less.').nullable(),
  isRestDay: z.boolean(),
  isSickDay: z.boolean(),
});

export type DailyCheckinInput = z.infer<typeof dailyCheckinSchema>;
