import { MAX_PHOTO_BYTES } from '@drms/shared';

/** Aimed at about 80 KB: clear enough to recognise a shop front, small enough for the free database. */
const TARGET_BYTES = 90 * 1024;
const STEPS = [
  { side: 1024, quality: 0.7 },
  { side: 1024, quality: 0.5 },
  { side: 800, quality: 0.5 },
  { side: 640, quality: 0.4 },
];

/** Keeps the proportions and never enlarges. */
export function fitInside(width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Redraws a photo smaller. Redrawing also drops what the camera hid in the file, such as the
 * place and time it was taken. JPEG, because Safari cannot write WebP.
 */
export async function compressPhoto(file: Blob): Promise<Blob> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Không đọc được ảnh này. Chụp lại hoặc chọn ảnh khác.');
  }
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    let smallest: Blob | null = null;
    for (const { side, quality } of STEPS) {
      Object.assign(canvas, fitInside(image.width, image.height, side));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      smallest = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (smallest && smallest.size <= TARGET_BYTES) break;
    }
    if (!smallest || smallest.size > MAX_PHOTO_BYTES) throw new Error('Ảnh quá lớn. Chụp lại hoặc chọn ảnh khác.');
    return smallest;
  } finally {
    image.close();
  }
}
