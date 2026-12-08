import { writtenFiles } from '../../../test/fileSystemMock';
import { compressToLimit, MAX_PHOTO_BYTES, PhotoTooLargeError, type PhotoEncoder } from '../photo';

// jest.setup.ts replaces readPhoto everywhere; these tests need the real one (the stand-in hid a bug
// that broke every photo upload on the phone).
const { readPhoto } = jest.requireActual<typeof import('../photo')>('../photo');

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

describe('readPhoto', () => {
  const NodeBlob = globalThis.Blob;
  /** React Native's Blob (Libraries/Blob/BlobManager.js) refuses ArrayBuffer parts; Node's accepts them. */
  class ReactNativeBlob extends NodeBlob {
    constructor(parts?: BlobPart[], opts?: BlobPropertyBag) {
      if (parts?.some((p) => p instanceof ArrayBuffer || ArrayBuffer.isView(p))) {
        throw new Error("Creating blobs from 'ArrayBuffer' and 'ArrayBufferView' are not supported");
      }
      super(parts, opts);
    }
  }
  beforeEach(() => {
    globalThis.Blob = ReactNativeBlob as typeof Blob;
    writtenFiles.clear();
  });
  afterEach(() => {
    globalThis.Blob = NodeBlob;
  });

  it('reads the file through fetch, which works with the React Native Blob', async () => {
    writtenFiles.set('file:///documents/pending-photos/a.jpg', 'jpeg');
    const fetchFile = jest.fn(async () => ({ blob: async () => new ReactNativeBlob(['jpeg-bytes'], { type: 'image/jpeg' }) }) as unknown as Response);
    const blob = await readPhoto('file:///documents/pending-photos/a.jpg', fetchFile);
    expect(fetchFile).toHaveBeenCalledWith('file:///documents/pending-photos/a.jpg');
    expect(blob.size).toBe(10);
  });

  it('fails when the file is gone or empty', async () => {
    const fetchFile = jest.fn(async () => ({ blob: async () => new ReactNativeBlob([]) }) as unknown as Response);
    await expect(readPhoto('file:///gone.jpg', fetchFile)).rejects.toThrow('not on the phone');
    expect(fetchFile).not.toHaveBeenCalled();
    writtenFiles.set('file:///empty.jpg', '');
    await expect(readPhoto('file:///empty.jpg', fetchFile)).rejects.toThrow('empty');
  });
});
