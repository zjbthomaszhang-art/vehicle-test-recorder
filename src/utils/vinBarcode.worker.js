import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({ overrides: { locateFile: () => wasmUrl } });

// Decode away from the UI thread. The caller only sends one frame at a time.
self.onmessage = async ({ data }) => {
  try {
    const results = await readBarcodes(data, { tryHarder: true, tryRotate: true });
    self.postMessage(results.map(result => result.text));
  } catch {
    self.postMessage(null);
  }
};
