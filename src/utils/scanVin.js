import { vinCandidates } from './assistant.js';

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

async function readPrintedVin(canvas, signal) {
  const { createWorker, PSM } = await import('tesseract.js');
  if (signal.aborted) return [];
  const root = location.origin + '/ocr';
  const worker = await createWorker('eng', 1, {
    workerPath: root + '/worker.min.js', langPath: root,
    corePath: root + '/tesseract-core-lstm.wasm.js',
    errorHandler: () => { /* The caller handles failed recognition and timeouts. */ }
  });
  const cancel = () => worker.terminate();
  signal.addEventListener('abort', cancel);
  try {
    for (const mode of [PSM.SPARSE_TEXT, PSM.SINGLE_LINE]) {
      if (signal.aborted) break;
      await worker.setParameters({ tessedit_pageseg_mode: mode, tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' });
      const candidates = vinCandidates([(await worker.recognize(canvas)).data.text]);
      if (candidates.length) return candidates;
    }
    return [];
  } finally {
    signal.removeEventListener('abort', cancel);
    await worker.terminate();
  }
}

export async function scanVin(file, signal) {
  const canvas = await imageCanvas(file, 2200);
  if (signal.aborted) return;
  let symbols = [];
  try {
    const { readSymbols } = await import('./vinBarcode.js');
    if (signal.aborted) return;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    symbols = await readSymbols(pixels);
  } catch {
    // A browser without the barcode runtime can still try printed text.
  }
  if (signal.aborted) return;
  const codes = vinCandidates(symbols);
  if (codes.length) return { candidates: codes, source: '条码或二维码' };
  const candidates = await readPrintedVin(canvas, signal);
  return { candidates, source: '照片文字', unrelatedCode: symbols.length > 0 };
}
