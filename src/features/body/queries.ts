'use client';

import {
  bodyMeasurementInputSchema,
  progressPhotoMetaSchema,
  type BodyMeasurementInput,
  type ProgressPhotoMetaInput,
} from '@/features/body/schemas';
import type { BodyPageData, ProgressPhotoView } from '@/features/body/types';
import { enqueueMutation } from '@/lib/offline/queue';
import { isLikelyNetworkError } from '@/lib/offline/sync';
import { createClient } from '@/lib/supabase/client';
import { generateUuid } from '@/lib/utils/uuid';
import type { BodyMeasurement, ProgressPhoto, WeightLog } from '@/types';

const BODY_SNAPSHOT_PREFIX = 'sprout_body_v1_';
const PHOTO_SIGNED_URL_TTL_SECONDS = 3600;
const MAX_PROGRESS_PHOTO_DIMENSION_PX = 1280;

function getBodySnapshotKey(userId: string): string {
  return `${BODY_SNAPSHOT_PREFIX}${userId}`;
}

function readSnapshot(userId: string): BodyPageData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getBodySnapshotKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as BodyPageData;
  } catch {
    return null;
  }
}

export function saveBodySnapshot(userId: string, data: BodyPageData): void {
  if (typeof window === 'undefined') return;
  try {
    // Strip ephemeral signed URLs from localStorage snapshot
    const sanitized: BodyPageData = {
      weightHistory: data.weightHistory,
      measurements: data.measurements,
      photos: data.photos.map((p) => ({ ...p, signedUrl: null })),
    };
    window.localStorage.setItem(getBodySnapshotKey(userId), JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeWeightRow(row: WeightLog): WeightLog {
  return {
    ...row,
    weight_kg: Number(row.weight_kg),
  };
}

function normalizeMeasurementRow(row: BodyMeasurement): BodyMeasurement {
  return {
    ...row,
    waist_cm: row.waist_cm !== null ? Number(row.waist_cm) : null,
    chest_cm: row.chest_cm !== null ? Number(row.chest_cm) : null,
    hips_cm: row.hips_cm !== null ? Number(row.hips_cm) : null,
    arm_cm: row.arm_cm !== null ? Number(row.arm_cm) : null,
    thigh_cm: row.thigh_cm !== null ? Number(row.thigh_cm) : null,
    body_fat_pct: row.body_fat_pct !== null ? Number(row.body_fat_pct) : null,
  };
}

export async function getBodyDataClient(userId: string): Promise<BodyPageData> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (
      readSnapshot(userId) ?? {
        weightHistory: [],
        measurements: [],
        photos: [],
      }
    );
  }

  const supabase = createClient();

  try {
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

    if (weightsRes.error) throw new Error(weightsRes.error.message);
    if (measurementsRes.error) throw new Error(measurementsRes.error.message);
    if (photosRes.error) throw new Error(photosRes.error.message);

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

    const data: BodyPageData = {
      weightHistory: (weightsRes.data ?? []).map(normalizeWeightRow),
      measurements: (measurementsRes.data ?? []).map(normalizeMeasurementRow),
      photos: rawPhotos.map((p) => ({
        ...p,
        signedUrl: signedUrlMap.get(p.storage_path) ?? null,
      })),
    };

    saveBodySnapshot(userId, data);
    return data;
  } catch (err) {
    if (isLikelyNetworkError(err)) {
      const cached = readSnapshot(userId);
      if (cached) return cached;
    }
    throw err;
  }
}

export async function upsertBodyMeasurementWithOffline(
  userId: string,
  input: BodyMeasurementInput,
): Promise<{ queued: boolean; row: BodyMeasurement }> {
  const parsed = bodyMeasurementInputSchema.parse(input);
  const createdAt = new Date().toISOString();
  const row: BodyMeasurement = {
    id: parsed.id,
    user_id: userId,
    log_date: parsed.logDate,
    waist_cm: parsed.waistCm,
    chest_cm: parsed.chestCm,
    hips_cm: parsed.hipsCm,
    arm_cm: parsed.armCm,
    thigh_cm: parsed.thighCm,
    body_fat_pct: parsed.bodyFatPct,
    created_at: createdAt,
  };

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase.from('body_measurements').upsert(
        {
          id: parsed.id,
          user_id: userId,
          log_date: parsed.logDate,
          waist_cm: parsed.waistCm,
          chest_cm: parsed.chestCm,
          hips_cm: parsed.hipsCm,
          arm_cm: parsed.armCm,
          thigh_cm: parsed.thighCm,
          body_fat_pct: parsed.bodyFatPct,
        },
        { onConflict: 'user_id,log_date' },
      );
      if (error) throw new Error(error.message);
      return { queued: false, row };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'upsert_body_measurement',
    createdAt,
    retryCount: 0,
    payload: {
      id: parsed.id,
      logDate: parsed.logDate,
      waistCm: parsed.waistCm,
      chestCm: parsed.chestCm,
      hipsCm: parsed.hipsCm,
      armCm: parsed.armCm,
      thighCm: parsed.thighCm,
      bodyFatPct: parsed.bodyFatPct,
    },
  });
  return { queued: true, row };
}

export async function deleteBodyMeasurementWithOffline(
  userId: string,
  id: string,
): Promise<{ queued: boolean }> {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!offline) {
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('body_measurements')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      if (error) throw new Error(error.message);
      return { queued: false };
    } catch (err) {
      if (!isLikelyNetworkError(err)) throw err;
    }
  }

  await enqueueMutation({
    id: generateUuid(),
    userId,
    kind: 'delete_body_measurement',
    createdAt: new Date().toISOString(),
    retryCount: 0,
    payload: { id },
  });
  return { queued: true };
}

export async function deleteWeightLogClient(userId: string, id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from('weight_logs')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

/**
 * Resizes a user-selected image file client-side so its longest edge is at most 1280px,
 * encoding as JPEG to keep private storage usage fast and light.
 */
export async function resizeProgressPhoto(
  file: File,
  maxDimension = MAX_PROGRESS_PHOTO_DIMENSION_PX,
): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Selected image has invalid dimensions.');
    }

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob) {
      throw new Error('Could not process image.');
    }
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadProgressPhoto(
  userId: string,
  file: File,
  meta: ProgressPhotoMetaInput,
): Promise<ProgressPhotoView> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to upload progress photos.');
  }

  const parsed = progressPhotoMetaSchema.parse(meta);
  const resizedBlob = await resizeProgressPhoto(file);
  const storagePath = `${userId}/${parsed.id}.jpg`;

  const supabase = createClient();
  const { error: uploadError } = await supabase.storage
    .from('progress-photos')
    .upload(storagePath, resizedBlob, {
      contentType: 'image/jpeg',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: inserted, error: dbError } = await supabase
    .from('progress_photos')
    .insert({
      id: parsed.id,
      user_id: userId,
      log_date: parsed.logDate,
      storage_path: storagePath,
      angle: parsed.angle,
    })
    .select('*')
    .single();

  if (dbError || !inserted) {
    // Roll back orphan storage object if metadata insert fails
    await supabase.storage.from('progress-photos').remove([storagePath]);
    throw new Error(dbError?.message ?? 'Could not save progress photo.');
  }

  const { data: signed } = await supabase.storage
    .from('progress-photos')
    .createSignedUrl(storagePath, PHOTO_SIGNED_URL_TTL_SECONDS);

  return {
    ...inserted,
    signedUrl: signed?.signedUrl ?? null,
  };
}

export async function deleteProgressPhoto(
  userId: string,
  photo: Pick<ProgressPhoto, 'id' | 'storage_path'>,
): Promise<void> {
  const supabase = createClient();

  const { error: dbError } = await supabase
    .from('progress_photos')
    .delete()
    .eq('id', photo.id)
    .eq('user_id', userId);

  if (dbError) throw new Error(dbError.message);

  await supabase.storage.from('progress-photos').remove([photo.storage_path]);
}
