import { z } from 'zod';
import { isoDateSchema } from '@/features/food/log-schemas';

export const PHOTO_ANGLES = ['front', 'side', 'back'] as const;

export const bodyMeasurementInputSchema = z
  .object({
    id: z.string().uuid(),
    logDate: isoDateSchema,
    waistCm: z.number().min(20).max(300).nullable(),
    chestCm: z.number().min(20).max(300).nullable(),
    hipsCm: z.number().min(20).max(300).nullable(),
    armCm: z.number().min(10).max(150).nullable(),
    thighCm: z.number().min(15).max(200).nullable(),
    bodyFatPct: z.number().min(2).max(75).nullable(),
  })
  .refine(
    (data) =>
      data.waistCm !== null ||
      data.chestCm !== null ||
      data.hipsCm !== null ||
      data.armCm !== null ||
      data.thighCm !== null ||
      data.bodyFatPct !== null,
    { message: 'Enter at least one measurement value.' },
  );

export const progressPhotoMetaSchema = z.object({
  id: z.string().uuid(),
  logDate: isoDateSchema,
  angle: z.enum(PHOTO_ANGLES),
});

export type PhotoAngle = (typeof PHOTO_ANGLES)[number];
export type BodyMeasurementInput = z.infer<typeof bodyMeasurementInputSchema>;
export type ProgressPhotoMetaInput = z.infer<typeof progressPhotoMetaSchema>;
