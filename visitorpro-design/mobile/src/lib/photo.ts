import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Photos leave the phone under this size (Milestone 3). */
export const MAX_PHOTO_BYTES = 300 * 1024;

export type EncodedPhoto = { uri: string; size: number };
/** Re-encodes an image at a width and JPEG quality and reports the file size. */
export type PhotoEncoder = (uri: string, width: number, quality: number) => Promise<EncodedPhoto>;

/** Width first (a gate photo does not need more), then quality, from best to smallest. */
const WIDTHS = [1280, 1024, 800, 640, 480];
const QUALITIES = [0.7, 0.55, 0.4];

export class PhotoTooLargeError extends Error {
  constructor() {
    super('The photo could not be made small enough');
  }
}

/** Tries each width and quality in turn and returns the first encoding under the limit. */
export async function compressToLimit(uri: string, encode: PhotoEncoder, limit = MAX_PHOTO_BYTES): Promise<EncodedPhoto> {
  for (const width of WIDTHS) {
    for (const quality of QUALITIES) {
      const out = await encode(uri, width, quality);
      if (out.size > 0 && out.size < limit) return out;
    }
  }
  throw new PhotoTooLargeError();
}

const encodeOnDevice: PhotoEncoder = async (uri, width, quality) => {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width, height: null });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
  return { uri: saved.uri, size: new File(saved.uri).size ?? Number.POSITIVE_INFINITY };
};

/** Compresses a camera photo on the device to under 300 KB, as a JPEG. */
export function compressPhoto(uri: string): Promise<EncodedPhoto> {
  return compressToLimit(uri, encodeOnDevice);
}

/**
 * Reads a local file for upload, as a Blob React Native's fetch can send.
 *
 * Never `new Blob([arrayBuffer])`: React Native's Blob throws "Creating blobs from 'ArrayBuffer' and
 * 'ArrayBufferView' are not supported" (Node's Blob accepts it, so tests passed while every photo
 * upload failed on the phone). fetch() of the file:// URI gives a native-backed Blob instead.
 */
export async function readPhoto(uri: string, fetchFile: typeof fetch = fetch): Promise<Blob> {
  if (!new File(uri).exists) throw new Error('The photo file is not on the phone');
  const res = await fetchFile(uri);
  const blob = await res.blob();
  if (blob.size === 0) throw new Error('The photo file is empty');
  return blob;
}

/**
 * Moves a compressed photo out of the cache (which the system may clear) into app documents, where it
 * waits until its queued item uploads it (rule 4: photos stay on the phone until upload).
 */
export async function keepPhoto(uri: string): Promise<string> {
  const dir = new Directory(Paths.document, 'pending-photos');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const source = new File(uri);
  const target = new File(dir, source.name);
  await source.move(target);
  return target.uri;
}

/** Deletes a photo the phone no longer needs (uploaded, or its queued item was discarded). */
export function dropPhoto(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Already gone: nothing to clean up.
  }
}
