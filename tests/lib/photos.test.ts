import { describe, it, expect, vi, afterEach } from 'vitest';
import { MAX_PHOTO_EDGE, MAX_UNSHRUNK_BYTES, photoToDataUrl } from '@/lib/photos';

/** jsdom has no canvas or image decoder; both are stubbed and the calls checked. */

const file = (bytes = 10, type = 'image/png') =>
  new File([new Uint8Array(bytes)], 'p.png', { type });

function stubDecoder(width: number, height: number) {
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => bitmap)
  );
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  const encode = vi
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/jpeg;base64,small');
  return { bitmap, context, encode };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('photoToDataUrl', () => {
  it.each([
    ['landscape', 4000, 3000, MAX_PHOTO_EDGE, 1200],
    ['portrait', 3000, 4000, 1200, MAX_PHOTO_EDGE],
    ['already small', 640, 480, 640, 480],
    ['very thin', 16_000, 2, MAX_PHOTO_EDGE, 1],
  ])('scales a %s photo', async (_label, width, height, outWidth, outHeight) => {
    const { bitmap, context, encode } = stubDecoder(width, height);

    // Far over the unshrunk limit: that limit is only for photos kept as they are.
    expect(await photoToDataUrl(file(MAX_UNSHRUNK_BYTES + 1))).toBe('data:image/jpeg;base64,small');

    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, outWidth, outHeight);
    expect(encode).toHaveBeenCalledWith('image/jpeg', expect.any(Number));
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('paints white first, so clear areas do not turn black', async () => {
    const { context } = stubDecoder(100, 100);
    await photoToDataUrl(file());

    expect(context.fillStyle).toBe('#fff');
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
      context.drawImage.mock.invocationCallOrder[0]!
    );
  });

  it('keeps a photo the browser cannot decode as it is', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported')));
    expect(await photoToDataUrl(file(3, 'image/heic'))).toBe('data:image/heic;base64,AAAA');
  });

  it('refuses one it cannot decode that is over the limit', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported')));
    await expect(photoToDataUrl(file(MAX_UNSHRUNK_BYTES + 1, 'image/heic'))).rejects.toThrow(
      /too large/
    );
  });
});
