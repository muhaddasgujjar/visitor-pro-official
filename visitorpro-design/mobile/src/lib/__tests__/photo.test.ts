import { compressToLimit, MAX_PHOTO_BYTES, PhotoTooLargeError, type PhotoEncoder } from '../photo';

describe('photo compression', () => {
  it('keeps photos under 300 KB', () => {
    expect(MAX_PHOTO_BYTES).toBe(300 * 1024);
  });

  it('steps width and quality down until the photo is under the limit', async () => {
    const tries: string[] = [];
    // Size falls with width and quality, like a real JPEG.
    const encode: PhotoEncoder = async (uri, width, quality) => {
      tries.push(`${width}@${quality}`);
      return { uri: `${uri}#${width}`, size: Math.round(width * width * quality * 0.6) };
    };
    const out = await compressToLimit('file:///shot.jpg', encode);
    expect(out.size).toBeLessThan(MAX_PHOTO_BYTES);
    expect(tries[0]).toBe('1280@0.7');
    // Width drops only after every quality failed at the larger width.
    expect(tries).toEqual(['1280@0.7', '1280@0.55', '1280@0.4', '1024@0.7', '1024@0.55', '1024@0.4']);
    expect(out.uri).toBe('file:///shot.jpg#1024');
  });

  it('fails clearly when nothing fits', async () => {
    await expect(compressToLimit('file:///huge.jpg', async (uri) => ({ uri, size: 10_000_000 }))).rejects.toBeInstanceOf(PhotoTooLargeError);
  });
});
