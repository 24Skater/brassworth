import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNativeDetectorAvailable, resolveDetector, zxingLocateFile } from '@/lib/scan/detector';

afterEach(() => {
  delete (globalThis as Record<string, unknown>).BarcodeDetector;
  vi.restoreAllMocks();
});

describe('isNativeDetectorAvailable', () => {
  it('is false when the browser has no BarcodeDetector', () => {
    expect(isNativeDetectorAvailable()).toBe(false);
  });

  it('is true when the browser has one', () => {
    (globalThis as Record<string, unknown>).BarcodeDetector = class {};
    expect(isNativeDetectorAvailable()).toBe(true);
  });
});

describe('resolveDetector', () => {
  it('uses the native detector when the browser has one', async () => {
    const construct = vi.fn();
    (globalThis as Record<string, unknown>).BarcodeDetector = class {
      constructor(options: unknown) {
        construct(options);
      }
    };

    await resolveDetector();

    expect(construct).toHaveBeenCalledWith({ formats: ['qr_code'] });
  });

  it('points the ponyfill at the pinned WebAssembly path the CSP allows', () => {
    expect(zxingLocateFile('zxing_reader.wasm', 'https://app.example/assets/')).toBe(
      'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.3/dist/reader/zxing_reader.wasm'
    );
  });

  it('leaves non-WebAssembly files where the ponyfill expects them', () => {
    expect(zxingLocateFile('zxing_reader.data', 'https://app.example/assets/')).toBe(
      'https://app.example/assets/zxing_reader.data'
    );
  });

  it('pins the same zxing-wasm version the ponyfill was built against', async () => {
    const { ZXING_WASM_VERSION } = await import('barcode-detector/ponyfill');
    expect(zxingLocateFile('zxing_reader.wasm', '')).toContain(`zxing-wasm@${ZXING_WASM_VERSION}/`);
  });

  it('falls back to the ponyfill and still detects', async () => {
    const detector = await resolveDetector();

    expect(typeof detector.detect).toBe('function');
  });
  it('falls back when the browser has a detector that cannot read QR', async () => {
    // A constructor that exists but does not support the format reads to a
    // user as a camera that simply never works.
    const construct = vi.fn();
    class Fake {
      constructor(options: unknown) {
        construct(options);
      }
      static getSupportedFormats() {
        return Promise.resolve(['ean_13']);
      }
    }
    (globalThis as Record<string, unknown>).BarcodeDetector = Fake;

    const detector = await resolveDetector();

    expect(construct).not.toHaveBeenCalled();
    expect(typeof detector.detect).toBe('function');
  });

  it('uses the native detector when it reports QR support', async () => {
    const construct = vi.fn();
    class Fake {
      constructor(options: unknown) {
        construct(options);
      }
      static getSupportedFormats() {
        return Promise.resolve(['qr_code', 'ean_13']);
      }
    }
    (globalThis as Record<string, unknown>).BarcodeDetector = Fake;

    await resolveDetector();

    expect(construct).toHaveBeenCalledWith({ formats: ['qr_code'] });
  });
});
