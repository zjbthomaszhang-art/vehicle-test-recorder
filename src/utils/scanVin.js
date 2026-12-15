import { findVin } from './assistant.js';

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

export async function scanVin(file, signal) {
  const canvas = await imageCanvas(file, 2200);
  const { BinaryBitmap, HybridBinarizer, HTMLCanvasElementLuminanceSource, MultiFormatReader } = await import('@zxing/library');
  try {
    const bitmap = new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(canvas)));
    const vin = findVin(new MultiFormatReader().decode(bitmap).getText());
    if (vin) return vin;
  } catch { /* No readable barcode. Try printed characters. */ }
  const { createWorker, PSM } = await import('tesseract.js');
  if (signal.aborted) return '';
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
      const vin = findVin((await worker.recognize(canvas)).data.text);
      if (vin) return vin;
    }
    return '';
  } finally {
    signal.removeEventListener('abort', cancel);
    await worker.terminate();
  }
}
