// One decoder per session, shared by all its frames. null means the runtime
// failed, while an empty array means it ran successfully and found no codes.
export function createBarcodeReader(signal) {
  let worker, timeout, pending;
  function finish(result) {
    clearTimeout(timeout);
    pending?.(result);
    pending = null;
  }
  function close() {
    signal.removeEventListener('abort', close);
    worker?.terminate();
    worker = null;
    finish(null);
  }
  try {
    worker = new Worker(new URL('./vinBarcode.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => e.data === null ? close() : finish(e.data);
    worker.onerror = close;
    signal.addEventListener('abort', close, { once: true });
  } catch { close(); }
  return {
    close,
    read(canvas) {
      if (signal.aborted || !worker) return Promise.resolve(null);
      return new Promise(resolve => {
        pending = resolve;
        timeout = setTimeout(close, 8000);
        try {
          const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
          worker.postMessage(pixels, [pixels.data.buffer]);
        } catch { close(); }
      });
    }
  };
}
