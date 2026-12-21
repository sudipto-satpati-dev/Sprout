import { createClient } from '@/lib/supabase/client';
import { resizeImageToJpeg } from '@/lib/utils/image';
import { generateUuid } from '@/lib/utils/uuid';

export const AVATAR_BUCKET = 'avatars';
export const MAX_AVATAR_INPUT_BYTES = 10 * 1024 * 1024;
export const MAX_AVATAR_DIMENSION_PX = 512;

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const AVATAR_PUBLIC_PREFIX = `/storage/v1/object/public/${AVATAR_BUCKET}/`;

/**
 * Validates a selected image file before resizing and uploading it as an avatar.
 * Returns a user-facing error message, or null when valid.
 */
export function validateAvatarFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type.toLowerCase())) {
    return 'Please choose a JPG, PNG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'The selected image file is empty.';
  }
  if (file.size > MAX_AVATAR_INPUT_BYTES) {
    return 'Please choose an image smaller than 10 MB.';
  }
  return null;
}

/**
 * Extracts the storage object path when an avatar URL points to this user's folder
 * inside the Supabase `avatars` bucket; returns null for external (e.g. OAuth) URLs.
 */
export function extractOwnedAvatarPath(
  avatarUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!avatarUrl || !userId) return null;
  try {
    const parsed = new URL(avatarUrl);
    const prefixIndex = parsed.pathname.indexOf(AVATAR_PUBLIC_PREFIX);
    if (prefixIndex === -1) return null;
    const rawPath = parsed.pathname.slice(prefixIndex + AVATAR_PUBLIC_PREFIX.length);
    const decodedPath = decodeURIComponent(rawPath);
    if (!decodedPath.startsWith(`${userId}/`) || decodedPath.includes('..')) {
      return null;
    }
    return decodedPath;
  } catch {
    return null;
  }
}

/**
 * Resizes an image to a 512px square JPEG, uploads it to the `avatars` bucket,
 * updates `profiles.avatar_url`, and removes any previously uploaded avatar file.
 */
export async function uploadUserAvatar(
  userId: string,
  file: File,
  previousAvatarUrl?: string | null,
): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to upload a profile photo.');
  }

  const validationError = validateAvatarFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const resizedBlob = await resizeImageToJpeg(file, {
    maxDimension: MAX_AVATAR_DIMENSION_PX,
    quality: 0.88,
    squareCrop: true,
  });

  const storagePath = `${userId}/avatar-${generateUuid()}.jpg`;
  const supabase = createClient();

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(storagePath, resizedBlob, {
      contentType: 'image/jpeg',
      upsert: false,
      cacheControl: '31536000',
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: urlData } = supabase.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(storagePath);
  const publicUrl = urlData.publicUrl;

  const { error: dbError } = await supabase
    .from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', userId);

  if (dbError) {
    await supabase.storage.from(AVATAR_BUCKET).remove([storagePath]);
    throw new Error(dbError.message);
  }

  const oldPath = extractOwnedAvatarPath(previousAvatarUrl, userId);
  if (oldPath && oldPath !== storagePath) {
    await supabase.storage.from(AVATAR_BUCKET).remove([oldPath]);
  }

  return publicUrl;
}

/**
 * Clears `profiles.avatar_url` and deletes the user's owned avatar object if present.
 */
export async function removeUserAvatar(
  userId: string,
  currentAvatarUrl?: string | null,
): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to remove your profile photo.');
  }

  const supabase = createClient();
  const { error: dbError } = await supabase
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', userId);

  if (dbError) {
    throw new Error(dbError.message);
  }

  const oldPath = extractOwnedAvatarPath(currentAvatarUrl, userId);
  if (oldPath) {
    await supabase.storage.from(AVATAR_BUCKET).remove([oldPath]);
  }
}
