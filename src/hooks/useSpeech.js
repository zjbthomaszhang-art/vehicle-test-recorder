import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCommand } from '../utils/assistant.js';
import { createLocalSpeech } from './localSpeech.js';

const localModel = import.meta.env.VITE_LOCAL_SPEECH_MODEL;
const recognitionErrors = {
  'not-allowed': '麦克风权限未开启，请在浏览器站点权限中允许录音。',
  'service-not-allowed': '浏览器的系统语音识别服务不可用。',
  'audio-capture': '无法打开麦克风，请检查设备及权限。',
  network: '系统语音识别服务连接失败，请检查网络或使用本地识别。',
};

export function useSpeech(receive, notify, { keepAlive = false } = {}) {
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const current = useRef(null);
  const callback = useRef(receive);
  const resume = useRef(null);
  const wanted = useRef(false);
  const retry = useRef(null);
  callback.current = receive;

  const stop = useCallback(() => {
    wanted.current = false;
    clearTimeout(retry.current);
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
    setListening(false);
    setLoading(false);
  }, []);
  useEffect(() => () => {
    wanted.current = false;
    clearTimeout(retry.current);
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
  }, []);

  useEffect(() => {
    if (!keepAlive) return;
    const visibility = () => {
      if (document.hidden) {
        clearTimeout(retry.current);
        const recognition = current.current;
        current.current = null;
        recognition?.abort();
        setListening(false);
        setLoading(false);
      } else if (wanted.current) resume.current?.();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [keepAlive]);

  function start() {
    if (current.current || document.hidden) return;
    if (localModel) {
      wanted.current = true;
      setLoading(true);
      current.current = createLocalSpeech(localModel, {
        ready() {
          setLoading(false);
          setListening(true);
          if (!keepAlive) notify('中文语音已就绪，请说一句指令。');
        },
        result(text) {
          callback.current(parseCommand(text), text);
        },
        error(message) {
          stop();
          notify(message);
        },
      });
      current.current.start();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const manual = '语音识别不可用，请检查网络和麦克风权限，或使用手动操作。';
    if (!Recognition) return notify(manual);
    wanted.current = true;
    clearTimeout(retry.current);
    try {
      const recognition = current.current = new Recognition();
      recognition.lang = 'zh-CN';
      recognition.continuous = true;
      recognition.onaudiostart = () => {
        if (current.current !== recognition) return;
        setLoading(false);
        setListening(true);
        if (!keepAlive) notify('正在聆听，请单独说一句指令。');
      };
      recognition.onresult = e => {
        for (let i = e.resultIndex; i < e.results.length && recognition === current.current; i++) {
          if (!e.results[i].isFinal) continue;
          const text = e.results[i][0].transcript.trim();
          callback.current(parseCommand(text), text);
        }
      };
      recognition.onerror = event => {
        if (keepAlive && event.error === 'no-speech') return;
        if (current.current === recognition) { stop(); notify(recognitionErrors[event.error] || manual); }
      };
      recognition.onend = () => {
        if (current.current === recognition) {
          current.current = null;
          setListening(false);
          setLoading(false);
          if (keepAlive && wanted.current) retry.current = setTimeout(start, 350);
          else notify('语音监听已结束，点按麦克风重新开启。');
        }
      };
      setLoading(true);
      recognition.start();
    } catch { stop(); notify(manual); }
  }
  resume.current = start;
  return { listening, loading, start, stop };
}
