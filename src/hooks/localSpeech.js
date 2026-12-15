import samplesUrl from './speechSamples.worklet.js?url';

// This recognizer uses the same lifecycle as the native browser recognizer.
// The microphone feeds a local worker and audio is never sent to the server.
export function createLocalSpeech(modelUrl, { ready, result, error }) {
  const controller = new AbortController();
  const { signal } = controller;
  let context, media, model, recognizer, sampler, timeout;
  function abort() {
    controller.abort();
    clearTimeout(timeout);
    sampler?.disconnect();
    media?.getTracks().forEach(track => track.stop());
    model?.terminate();
    if (context && context.state !== 'closed') context.close().catch(() => {});
  }
  function fail(message) {
    if (signal.aborted) return;
    abort();
    error(message);
  }

  async function start() {
    timeout = setTimeout(() => fail('中文语音模型加载超时，请检查本地连接后重试。'), 90000);
    try {
      context = new AudioContext();
      const resume = context.resume();
      resume.catch(() => {});
      media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      const { Model } = await import('vosk-browser');
      if (signal.aborted) return;
      model = new Model(new URL(modelUrl, location.origin).href, -1);
      const loaded = await new Promise(resolve => {
        signal.addEventListener('abort', () => resolve(false), { once: true });
        model.on('load', message => resolve(message.result));
        model.on('error', () => resolve(false));
      });
      if (signal.aborted) return;
      if (!loaded) return fail('无法加载本地中文语音模型。');
      await resume;
      await context.audioWorklet.addModule(samplesUrl);
      if (signal.aborted) return;
      recognizer = new model.KaldiRecognizer(context.sampleRate);
      recognizer.on('result', message => {
        const text = message.result.text?.trim();
        if (text && !signal.aborted) result(text);
      });
      recognizer.on('error', () => fail('本地语音识别已中断，请重试。'));
      sampler = new AudioWorkletNode(context, 'speech-samples', { numberOfOutputs: 0 });
      sampler.port.onmessage = event => {
        if (!signal.aborted) recognizer.acceptWaveformFloat(event.data, context.sampleRate);
      };
      context.createMediaStreamSource(media).connect(sampler);
      clearTimeout(timeout);
      ready();
    } catch (cause) {
      fail(cause.name === 'NotAllowedError'
        ? '麦克风权限未开启，请在浏览器站点权限中允许录音。'
        : '本地语音无法启动，请确认麦克风和本地测试地址可用。');
    }
  }
  return { start, abort };
}
