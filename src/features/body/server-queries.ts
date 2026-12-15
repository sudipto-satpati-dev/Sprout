import 'server-only';

import type { BodyPageData, ProgressPhotoView } from '@/features/body/types';
import { createClient } from '@/lib/supabase/server';
import type { BodyMeasurement, ProgressPhoto, WeightLog } from '@/types';

const PHOTO_SIGNED_URL_TTL_SECONDS = 3600;

export async function getBodyDataServer(userId: string): Promise<BodyPageData> {
  const supabase = await createClient();

  const [weightsRes, measurementsRes, photosRes] = await Promise.all([
    supabase
      .from('weight_logs')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: true })
      .limit(365),
    supabase
      .from('body_measurements')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .limit(120),
    supabase
      .from('progress_photos')
      .select('*')
      .eq('user_id', userId)
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(60),
  ]);

  const weightHistory: WeightLog[] = (weightsRes.data ?? []).map((row) => ({
    ...row,
    weight_kg: Number(row.weight_kg),
  }));

  const measurements: BodyMeasurement[] = (measurementsRes.data ?? []).map((row) => ({
    ...row,
    waist_cm: row.waist_cm !== null ? Number(row.waist_cm) : null,
    chest_cm: row.chest_cm !== null ? Number(row.chest_cm) : null,
    hips_cm: row.hips_cm !== null ? Number(row.hips_cm) : null,
    arm_cm: row.arm_cm !== null ? Number(row.arm_cm) : null,
    thigh_cm: row.thigh_cm !== null ? Number(row.thigh_cm) : null,
    body_fat_pct: row.body_fat_pct !== null ? Number(row.body_fat_pct) : null,
  }));

  const rawPhotos = (photosRes.data ?? []) as ProgressPhoto[];
  const signedUrlMap = new Map<string, string | null>();

  if (rawPhotos.length > 0) {
    const paths = rawPhotos.map((p) => p.storage_path);
    const { data: signedList } = await supabase.storage
      .from('progress-photos')
      .createSignedUrls(paths, PHOTO_SIGNED_URL_TTL_SECONDS);

    for (const entry of signedList ?? []) {
      if (entry.path) {
        signedUrlMap.set(entry.path, entry.signedUrl ?? null);
      }
    }
  }

  const photos: ProgressPhotoView[] = rawPhotos.map((p) => ({
    ...p,
    signedUrl: signedUrlMap.get(p.storage_path) ?? null,
  }));

  return {
    weightHistory,
    measurements,
    photos,
  };
}
