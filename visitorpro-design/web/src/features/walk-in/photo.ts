/** Photos leave the browser as a JPEG under this size, as they do from the mobile app. */
export const MAX_PHOTO_BYTES = 300 * 1024;
const LONGEST_SIDES = [1280, 1024, 800, 640, 480];
const QUALITIES = [0.8, 0.65, 0.5];

export class PhotoError extends Error {}

export type Encode = (longestSide: number, quality: number) => Promise<Blob | null>;

/** Tries sizes from best to smallest and returns the first one under the limit. */
export async function firstUnderLimit(encode: Encode, limit = MAX_PHOTO_BYTES): Promise<Blob> {
  for (const side of LONGEST_SIDES) {
    for (const quality of QUALITIES) {
      const blob = await encode(side, quality);
      if (blob && blob.size > 0 && blob.size < limit) return blob;
    }
  }
  throw new PhotoError('The photo could not be made small enough');
}

/**
 * Redraws a chosen file or the camera's current frame as a small JPEG. Redrawing also drops the
 * file's metadata (location, device). The frame is copied once first, so every try encodes the same one.
 */
export async function toJpeg(source: Blob | HTMLVideoElement): Promise<Blob> {
  let frame: ImageBitmap;
  try {
    frame = await createImageBitmap(source);
  } catch {
    // Not an image, or a kind this browser cannot read (such as HEIC in Chrome).
    throw new PhotoError('The image could not be read');
  }
  try {
    const canvas = document.createElement('canvas');
    const draw = canvas.getContext('2d');
    if (!draw) throw new PhotoError('No canvas');
    return await firstUnderLimit((side, quality) => {
      const scale = Math.min(1, side / Math.max(frame.width, frame.height));
      canvas.width = Math.max(1, Math.round(frame.width * scale));
      canvas.height = Math.max(1, Math.round(frame.height * scale));
      // JPEG has no transparency: a see-through PNG gets a white background, not black.
      draw.fillStyle = '#fff';
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.drawImage(frame, 0, 0, canvas.width, canvas.height);
      return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    });
  } finally {
    frame.close();
  }
}
