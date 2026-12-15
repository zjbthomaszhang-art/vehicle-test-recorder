import { vinCandidates } from './assistant.js';
import { createVinOcr } from './scanVin.js';
import { createBarcodeReader } from './vinBarcode.js';

const release = stream => stream?.getTracks().forEach(track => track.stop());
const aim = '将整行 VIN 横放在蓝框内，或将条码、二维码放在画面中央。';

export function createCameraFocus(track) {
  let modes;
  try {
    modes = track.getCapabilities?.()?.focusMode;
  } catch {
    return;
  }
  if (!Array.isArray(modes)) return;
  const continuous = modes.includes('continuous');
  const singleShot = modes.includes('single-shot');
  if (!continuous && !singleShot) return;

  function apply(mode, center = false) {
    const current = track.getConstraints?.() || {};
    const focus = { focusMode: mode };
    if (center) focus.pointsOfInterest = [{ x: 0.5, y: 0.5 }];
    const advanced = (current.advanced || []).map(entry => {
      const constraints = { ...entry };
      delete constraints.focusMode;
      delete constraints.pointsOfInterest;
      return constraints;
    }).filter(entry => Object.keys(entry).length);
    return track.applyConstraints({ ...current, advanced: [...advanced, focus] });
  }
  return {
    start: () => apply(continuous ? 'continuous' : 'single-shot'),
    async refocus(signal) {
      const mode = singleShot ? 'single-shot' : 'continuous';
      try {
        await apply(mode, true);
      } catch {
        if (!signal.aborted) await apply(mode);
      }
      if (!continuous || !singleShot || signal.aborted) return;
      // Give the lens time to settle before restoring continuous autofocus.
      await new Promise(resolve => setTimeout(resolve, 900));
      if (!signal.aborted) await apply('continuous');
    }
  };
}

export function createTextVerifier() {
  let previous = '';
  return candidates => {
    const value = candidates.length === 1 ? candidates[0] : '';
    const confirmed = value && previous === value;
    previous = value;
    return confirmed ? value : '';
  };
}

// Match the visible object-fit: cover region, even for portrait camera sensors.
export function frameBounds(width, height, aspect) {
  const w = Math.min(width, height * aspect);
  const h = Math.min(height, width / aspect);
  return [(width - w) / 2, (height - h) / 2, w, h];
}

function drawFrame(video, canvas) {
  const [x, y, width, height] = frameBounds(video.videoWidth, video.videoHeight, video.clientWidth / video.clientHeight);
  const scale = Math.min(1, 1440 / width);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, x, y, width, height, 0, 0, w, h);
}

function textStrip(frame) {
  const strip = document.createElement('canvas');
  strip.width = frame.width;
  strip.height = Math.round(frame.height * 0.32);
  const ctx = strip.getContext('2d');
  ctx.drawImage(frame, 0, -Math.round((frame.height - strip.height) / 2));
  return strip;
}

export function startVinCamera(video, signal, { status, match, fail, onFocus }) {
  let stream, decoder, timer, startup, ocr, ocrTimeout;
  let ocrStarted = false, ocrFailed = false, nextRead = 0;
  const verify = createTextVerifier();
  const frame = document.createElement('canvas');
  const inactive = () => signal.aborted || document.hidden;
  const leave = () => fail('扫描已暂停，点“重新扫描”可继续。');
  function cleanup() {
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', leave);
    clearTimeout(timer);
    clearTimeout(startup);
    clearTimeout(ocrTimeout);
    release(stream);
    video.srcObject = null;
  }
  function visibility() {
    if (document.hidden) leave();
  }
  signal.addEventListener('abort', cleanup, { once: true });
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', leave);

  function later() {
    if (!inactive()) timer = setTimeout(scanFrame, 160);
  }
  function startText() {
    ocrStarted = true;
    createVinOcr(signal).then(reader => { ocr = reader; }).catch(() => { ocrFailed = true; });
    ocrTimeout = setTimeout(() => { if (!ocr) ocrFailed = true; }, 20000);
  }
  function found(value, source) {
    // Keep a local preview of exactly the frame that matched, never upload it.
    frame.toBlob(blob => {
      if (!inactive()) match(value, source, blob);
    }, 'image/jpeg', 0.92);
  }

  async function analyze(symbols) {
    if (inactive()) return;
    if (symbols === null) decoder = null;
    const codes = vinCandidates(symbols || []);
    if (codes.length === 1) return found(codes[0], '条码或二维码');
    if (codes.length > 1) {
      verify([]);
      status('发现多个 VIN，请将目标码单独移入取景框。');
      return later();
    }
    const now = performance.now();
    if (now >= nextRead) {
      if (!ocrStarted) startText();
      if (ocr && !ocrFailed) {
        nextRead = now + 480;
        try {
          const texts = await ocr.read(textStrip(frame), true);
          if (inactive()) return;
          const value = verify(texts);
          if (value) return found(value, '实时文字');
          if (texts.length === 1) {
            status('已读到 VIN，请保持稳定…');
            return later();
          }
          status(texts.length > 1 ? '发现多个 VIN，请只对准一行号码。' : aim);
        } catch {
          ocrFailed = true;
        }
      }
    }
    if (inactive()) return;
    if (!decoder && ocrFailed) return fail('识别服务不可用，请重试或手动输入。');
    if (ocrFailed) status('文字识别暂不可用，仍可扫描条码和二维码。');
    else if (!decoder) status('条码识别暂不可用，请将 VIN 文字对准蓝框。');
    else if (symbols?.length) status('码中未找到 VIN，请对准车辆识别码。');
    later();
  }

  async function scanFrame() {
    if (inactive()) return;
    if (video.readyState < 2 || !video.videoWidth || !video.clientHeight) return later();
    try {
      drawFrame(video, frame);
      await analyze(decoder ? await decoder.read(frame) : []);
    } catch {
      if (!inactive()) fail('取景画面不可用，请重新扫描或选择相册。');
    }
  }

  async function open() {
    if (inactive()) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      return fail('实时扫描需使用 HTTPS 或 localhost。也可选择相册或手动输入。');
    }
    startup = setTimeout(() => fail('摄像头启动超时，请检查权限后重新扫描。'), 20000);
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      if (inactive()) return release(stream);
      const track = stream.getVideoTracks()[0];
      track.onended = () => {
        if (!inactive()) fail('摄像头已断开，请重新扫描。');
      };
      video.srcObject = stream;
      await video.play();
      if (inactive()) return;
    } catch (error) {
      if (!inactive()) fail(error.name === 'NotAllowedError'
        ? '未获得相机权限。请在浏览器中允许相机，或选择相册。'
        : '摄像头启动失败，请关闭其他相机应用，或选择相册。');
      return;
    }
    clearTimeout(startup);
    const focus = createCameraFocus(stream.getVideoTracks()[0]);
    if (focus) {
      Promise.resolve().then(focus.start).catch(() => {}).finally(() => {
        if (!inactive()) onFocus?.(() => focus.refocus(signal));
      });
    }
    status(aim);
    decoder = createBarcodeReader(signal);
    nextRead = performance.now() + 650;
    scanFrame();
  }
  // Skip the throwaway effect during React Strict Mode initialization.
  queueMicrotask(open);
}
