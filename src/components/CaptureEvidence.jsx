import { useState } from 'react';
import { API_BASE } from '../constants.js';
import { deviceKey } from '../utils/captureQueue.js';
import AssistantSheet, { MediaPreview } from './AssistantSheet.jsx';
import { Timeline } from './SmartAssistant.jsx';

export default function CaptureEvidence({ bug }) {
  const [open, show] = useState(false);
  const [files, display] = useState([]);
  const [message, notify] = useState('');
  if (!bug.capture_id) return null;
  const timing = JSON.parse(bug.capture_timing);

  async function load(key) {
    notify('加载中…');
    try {
      const blobs = await Promise.all(timing.files.map(async (_, i) => {
        const res = await fetch(API_BASE + '/captures/' + bug.id + '/' + i, { headers: { 'X-Capture-Key': key } });
        if (!res.ok) throw new Error();
        return res.blob();
      }));
      display(blobs);
      notify('');
    } catch { notify('请用原记录浏览器查看，或输入管理员配置的复核密钥。'); }
  }

  return <>
    <button className="text-xs text-blue-600 dark:text-blue-300 font-bold mr-2 py-1" onClick={e => {
      e.stopPropagation(); show(true); load(deviceKey());
    }}>查看取证 · {timing.files.length}</button>
    {open && <AssistantSheet title={'缺陷取证 #' + bug.id} close={() => { show(false); display([]); }}>
      <p className="break-words">{bug.description}</p>
      <Timeline timing={timing}/>
      {message && <p>{message}</p>}
      {message && message !== '加载中…' && <form onSubmit={e => { e.preventDefault(); load(e.target.elements.secret.value); }}>
        <input aria-label="复核密钥" name="secret" type="password" className="border p-2 rounded-xl bg-transparent w-2/3" placeholder="复核密钥"/>
        <button className="ml-3 text-blue-600">加载附件</button>
      </form>}
      {files.map((blob,i) => <MediaPreview key={i} blob={blob}/>)}
      <p className="text-xs break-all text-slate-500">事件编号 {bug.capture_id}</p>
    </AssistantSheet>}
  </>;
}
