/**
 * Every third-party URL the OCR and QR code paths fetch, pinned to exact
 * versions. The server CSP allows these paths and nothing else on the CDN
 * (server/app.ts); a test keeps the two lists and the installed package
 * versions in step, so a dependency bump fails CI instead of breaking OCR.
 */
const CDN = 'https://cdn.jsdelivr.net/npm';

export const TESSERACT_VERSION = '6.0.1';
export const TESSERACT_CORE_VERSION = '6.0.0';
export const ZXING_WASM_VERSION = '3.1.3';

/** Options for tesseract.js createWorker: nothing left to its implicit CDN defaults. */
export const TESSERACT_WORKER_OPTIONS = {
  workerPath: `${CDN}/tesseract.js@v${TESSERACT_VERSION}/dist/worker.min.js`,
  corePath: `${CDN}/tesseract.js-core@v${TESSERACT_CORE_VERSION}/`,
  langPath: `${CDN}/@tesseract.js-data/eng/4.0.0_best_int`,
} as const;

/** Where the QR ponyfill fetches its WebAssembly (its default is fastly.jsdelivr.net). */
export const ZXING_WASM_BASE = `${CDN}/zxing-wasm@${ZXING_WASM_VERSION}/dist/`;

/** LSTM_ONLY, tesseract.js's default engine mode; it selects the _best_int language data. */
export const TESSERACT_OEM = 1;
