import type { BodyMeasurement, ProgressPhoto, WeightLog } from '@/types';

export interface ProgressPhotoView extends ProgressPhoto {
  signedUrl: string | null;
}

export interface BodyPageData {
  weightHistory: WeightLog[];
  measurements: BodyMeasurement[];
  photos: ProgressPhotoView[];
}
