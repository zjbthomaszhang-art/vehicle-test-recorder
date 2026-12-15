import { vinCandidates } from './assistant.js';
import { createBarcodeReader } from './vinBarcode.js';

export async function imageCanvas(file, max = 1800) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const canvas = document.createElement('canvas');
    const ratio = Math.min(max / Math.max(img.width, img.height), 1);
    canvas.width = Math.round(img.width * ratio);
    canvas.height = Math.round(img.height * ratio);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(img.src); }
}

// Keep one OCR worker per scan, including consecutive frames from the camera.
export async function createVinOcr(signal) {
  const { createWorker, PSM } = await import('tesseract.js');
  if (signal.aborted) return;
  const root = location.origin + '/ocr';
  const worker = await createWorker('eng', 1, {
    workerPath: root + '/worker.min.js', langPath: root,
    corePath: root + '/tesseract-core-lstm.wasm.js',
    errorHandler: () => { /* The caller handles failed recognition and timeouts. */ }
  });
  if (signal.aborted) {
    await worker.terminate();
    return;
  }
  const close = () => {
    signal.removeEventListener('abort', close);
    return worker.terminate();
  };
  signal.addEventListener('abort', close, { once: true });
  return {
    close,
    async read(canvas, singleLine = false) {
      const modes = singleLine ? [PSM.SINGLE_LINE] : [PSM.SPARSE_TEXT, PSM.SINGLE_LINE];
      for (const mode of modes) {
        if (signal.aborted) break;
        await worker.setParameters({ tessedit_pageseg_mode: mode, tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' });
        if (signal.aborted) break;
        const candidates = vinCandidates([(await worker.recognize(canvas)).data.text]);
        if (candidates.length) return candidates;
      }
      return [];
    }
  };
}

export async function scanVin(file, signal) {
  const canvas = await imageCanvas(file, 2200);
  if (signal.aborted) return;
  const reader = createBarcodeReader(signal);
  let symbols;
  try {
    symbols = await reader.read(canvas) || [];
  } finally {
    reader.close();
  }
  if (signal.aborted) return;
  const codes = vinCandidates(symbols);
  if (codes.length) return { candidates: codes, source: '条码或二维码' };
  const ocr = await createVinOcr(signal);
  if (!ocr) return;
  try {
    const candidates = await ocr.read(canvas);
    return { candidates, source: '照片文字', unrelatedCode: symbols.length > 0 };
  } finally {
    await ocr.close();
  }
}
