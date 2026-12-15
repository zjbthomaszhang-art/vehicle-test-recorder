import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCommand } from '../utils/assistant.js';

export function useSpeech(receive, notify) {
  const [listening, setListening] = useState(false);
  const current = useRef(null);
  const callback = useRef(receive);
  callback.current = receive;

  const stop = useCallback(() => {
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
    setListening(false);
  }, []);
  useEffect(() => () => {
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
  }, []);

  function start() {
    if (current.current) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const manual = '语音识别不可用，请检查网络和麦克风权限，或使用手动操作。';
    if (!Recognition) return notify(manual);
    try {
      const recognition = current.current = new Recognition();
      recognition.lang = 'zh-CN';
      recognition.continuous = true;
      recognition.onresult = e => {
        for (let i = e.resultIndex; i < e.results.length && recognition === current.current; i++) {
          if (!e.results[i].isFinal) continue;
          const text = e.results[i][0].transcript.trim();
          callback.current(parseCommand(text), text);
        }
      };
      recognition.onerror = () => {
        if (current.current === recognition) { stop(); notify(manual); }
      };
      recognition.onend = () => {
        if (current.current === recognition) {
          current.current = null;
          setListening(false);
          notify('语音监听已结束，点按麦克风重新开启。');
        }
      };
      recognition.start();
      setListening(true);
      notify('正在聆听，请单独说一句指令。');
    } catch { stop(); notify(manual); }
  }
  return { listening, start, stop };
}
