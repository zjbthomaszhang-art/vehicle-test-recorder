import React, { useState } from 'react';
import { BookOpen, Mic } from 'lucide-react';
import { commands } from '../utils/assistant.js';
import AssistantSheet from './AssistantSheet.jsx';

import { useSpeech } from '../hooks/useSpeech.js';

function Guide({ close }) {
  const [message, notify] = useState('点选指令查看演示，或开启麦克风跟读。');
  function practice(command, text) {
    notify(command ? '已匹配「' + command[0] + '」 · ' + command[1] : '听到「' + text + '」，请按下方示例再试一次。');
  }
  const speech = useSpeech(practice, notify);
  return <AssistantSheet title="智能测试助手 · 指令指南" close={close}>
    <div className="rounded-2xl bg-blue-50 dark:bg-blue-950 p-4">
      <div className="flex justify-between items-center">
        <b>练习模式</b>
        <button className="flex items-center gap-1 bg-blue-600 rounded-xl text-white px-3 py-2" onClick={speech.listening ? speech.stop : speech.start}>
          <Mic size={16}/>{speech.listening ? '停止练习' : '跟读练习'}
        </button>
      </div>
      <p className="mt-2 text-blue-700 dark:text-blue-200" role="status">{message}</p>
    </div>
    <p className="text-xs leading-5">练习不会执行操作或保存录音。进入测试后允许麦克风，再说「开启语音模式」。说「关闭语音模式」后，页面继续等待唤醒词。浏览器可能联网处理监听期间的语音。</p>
    <p className="text-xs font-medium">示例 记录问题 → 车机黑屏三秒 → 拍照 → 结束记录</p>
    {commands.map(([name, action, group], i) => <React.Fragment key={name}>
      {group && <h3 className="font-bold text-xs text-slate-500 dark:text-slate-300 pt-1">{group}</h3>}
      <button className="flex items-center w-full gap-2 text-left rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5" onClick={e => {
        practice(commands[i]); e.currentTarget.closest('dialog').scrollTo({ top: 0, behavior: 'smooth' });
      }}>
        <b className="w-20 shrink-0 text-blue-600 dark:text-blue-300">{name}</b><span className="text-xs">{action}</span>
      </button>
    </React.Fragment>)}
  </AssistantSheet>;
}

export function GuideButton({ home, onOpen }) {
  const [open, show] = useState(false);
  return <>
    <button className="flex gap-1 items-center text-xs font-semibold text-blue-600 dark:text-blue-300 p-1" onClick={() => { onOpen?.(); show(true); }}>
      <BookOpen size={15}/>{home && '智能测试助手 · '}指令指南
    </button>
    {open && <Guide close={() => show(false)}/>}
  </>;
}
