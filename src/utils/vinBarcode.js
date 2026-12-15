import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// Use the local build asset even when the device cannot reach a public CDN.
prepareZXingModule({ overrides: { locateFile: () => wasmUrl } });

export async function readSymbols(pixels) {
  const results = await readBarcodes(pixels, { tryHarder: true, tryRotate: true });
  return results.map(result => result.text);
}
