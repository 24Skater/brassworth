/** Longest side of a stored photo, in pixels: sharp full-screen, a few hundred KB. */
export const MAX_PHOTO_EDGE = 1600;
const JPEG_QUALITY = 0.8;
/** Largest photo kept as it is, when the browser cannot decode it to shrink it. */
export const MAX_UNSHRUNK_BYTES = 5 * 1024 * 1024;

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * A photo as the data URL to store: scaled to MAX_PHOTO_EDGE and saved as JPEG.
 *
 * A format the browser cannot decode (HEIC outside Safari) is kept as it is, up
 * to MAX_UNSHRUNK_BYTES. Rejects when it is larger than that.
 */
export async function photoToDataUrl(file: File): Promise<string> {
  const bitmap =
    typeof createImageBitmap === 'function'
      ? await createImageBitmap(file).catch(() => null)
      : null;
  const canvas = document.createElement('canvas');
  const context = bitmap && canvas.getContext('2d');
  if (!bitmap || !context) {
    if (file.size > MAX_UNSHRUNK_BYTES) throw new Error('Photo is too large to store unshrunk.');
    return readAsDataUrl(file);
  }

  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  // JPEG has no transparency; without this, clear areas turn black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}
