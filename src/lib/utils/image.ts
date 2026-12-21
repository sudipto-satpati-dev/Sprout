'use client';

export interface ResizeImageOptions {
  /** Maximum edge length in pixels. */
  maxDimension: number;
  /** Output JPEG quality in [0, 1]. Defaults to 0.85. */
  quality?: number;
  /** When true, center-crops the image into a square with side <= maxDimension. */
  squareCrop?: boolean;
}

/**
 * Resizes (and optionally center-crops) a user-selected image file client-side
 * and encodes it as JPEG for fast, lightweight storage uploads.
 */
export async function resizeImageToJpeg(
  file: File,
  { maxDimension, quality = 0.85, squareCrop = false }: ResizeImageOptions,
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

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    let targetW: number;
    let targetH: number;

    if (squareCrop) {
      const side = Math.min(srcW, srcH);
      sx = Math.floor((srcW - side) / 2);
      sy = Math.floor((srcH - side) / 2);
      sw = side;
      sh = side;
      const outSide = Math.max(1, Math.min(maxDimension, side));
      targetW = outSide;
      targetH = outSide;
    } else {
      const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
      targetW = Math.max(1, Math.round(srcW * scale));
      targetH = Math.max(1, Math.round(srcH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    // Fill transparent pixels (e.g. PNG/WebP) with white before encoding as JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (!blob) {
      throw new Error('Could not process image.');
    }
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
