import { useEffect, useRef, useState } from 'react';
import { Mic, Camera, Inbox, Square } from 'lucide-react';
import { useSpeech } from '../hooks/useSpeech.js';
import { GuideButton } from './CommandGuide.jsx';
import AssistantSheet, { MediaPreview } from './AssistantSheet.jsx';
import { beijing, uuid } from '../utils/assistant.js';
import { imageCanvas } from '../utils/scanVin.js';
import { listCaptures, removeCapture, saveCapture, syncCaptures } from '../utils/captureQueue.js';

const primary = 'rounded-xl font-semibold px-3 py-2.5 bg-blue-600 text-white disabled:opacity-40';
const secondary = 'rounded-xl px-3 py-2.5 font-medium bg-slate-100 dark:bg-slate-800 disabled:opacity-40';
const release = stream => stream?.getTracks().forEach(t => t.stop());

async function requestMedia(options) {
  let expired = false;
  let timer;
  const permission = navigator.mediaDevices.getUserMedia(options).then(stream => {
    if (expired) { release(stream); throw new Error('Permission expired'); }
    return stream;
  });
  try {
    return await Promise.race([permission, new Promise((_, reject) => {
      timer = setTimeout(() => { expired = true; reject(new Error('Permission timeout')); }, 20000);
    })]);
  } finally { clearTimeout(timer); }
}

async function takePhoto() {
  const stream = await requestMedia({ video: { facingMode: { ideal: 'environment' } } });
  const video = document.createElement('video');
  try {
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    await new Promise(resolve => setTimeout(resolve, 550));
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 1800 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = video.videoWidth * ratio;
    canvas.height = video.videoHeight * ratio;
    const at = Date.now();
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return { canvas, at };
  } finally { release(stream); }
}

export function Timeline({ timing }) {
  const rows = [['开始测试', timing.startTime], ['车辆执行', timing.carExecTime], ['App 反馈', timing.appFeedbackTime],
    ['问题标记', timing.mark], ...timing.files.flatMap((f, i) => f.kind === 'audio' ?
      [['录音开始', f.at], ['录音结束', f.end]] : [[(f.imported ? '导入照片 ' : '拍照 ') + (i + 1), f.at]])];
  return <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-xs tabular-nums space-y-1">
    <div className="font-bold pb-1">{beijing(timing.mark).slice(0,10)} · 北京时间</div>
    {rows.filter(([, at]) => at).sort((a,b) => a[1] - b[1]).map(([label,at]) =>
      <div key={label} className={'flex justify-between ' + (at === timing.mark ? 'font-bold text-blue-500' : '')}>
        <span>{label}</span><span>{beijing(at).slice(11)}</span>
        <span className="w-20 text-right">{at > timing.mark && '+'}{((at - timing.mark) / 1000).toFixed(3)} s</span>
      </div>)}
    {!!timing.received && <p>服务器接收 {beijing(timing.received)}</p>}
  </div>;
}

export default function SmartAssistant({ activeCase, currentData, vin, sessionId, clientSessionId, mark, next, save, autoSave, setToast, paused }) {
  const [items, list] = useState([]);
  const [inbox, showInbox] = useState(false);
  const [draft, setDraft] = useState(null);
  const [message, notify] = useState('');
  const [recording, setRecording] = useState(false);
  const [elapsed, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const latest = useRef(null);
  const recorder = useRef(null);
  const timer = useRef(null);
  const locked = useRef(false);
  const finishing = useRef(false);
  const speech = useSpeech(control, notify);
  const stopListening = speech.stop;

  useEffect(() => {
    const refresh = () => listCaptures().then(rows => list(rows.sort((a,b) => b.mark - a.mark)))
      .catch(() => notify('本机草稿存储不可用，请检查浏览器设置。'));
    refresh();
    window.addEventListener('captures-changed', refresh);
    return () => {
      window.removeEventListener('captures-changed', refresh);
      clearInterval(timer.current);
      release(recorder.current?.stream);
    };
  }, []);

  useEffect(() => {
    if (paused || inbox) stopListening();
  }, [paused, inbox, stopListening]);

  // Preserve completed attachments and edited text even if the tab is later closed.
  useEffect(() => {
    if (!draft || saving || (!draft.description && !draft.files.length)) return;
    const timer = setTimeout(() => {
      if (finishing.current || latest.current !== draft) return;
      saveCapture(draft).catch(() => notify('本机自动保存失败，请检查存储空间。'));
    }, 450);
    return () => clearTimeout(timer);
  }, [draft, saving]);

  function change(value) {
    latest.current = value;
    setDraft(value);
  }
  function update(fields) {
    if (latest.current) change({ ...latest.current, ...fields });
  }
  function begin() {
    if (latest.current) return true;
    if (!activeCase?.id) { notify('当前无有效用例'); return false; }
    const { startTime, carExecTime, appFeedbackTime } = currentData;
    change({ id: uuid(), clientSessionId, sessionId, vin, caseId: activeCase.original_case_id || activeCase.id,
      title: activeCase.function, mark: Date.now(), startTime, carExecTime, appFeedbackTime, description: '', files: [] });
    autoSave();
    return true;
  }

  async function record() {
    if (locked.current || recorder.current || !begin()) return;
    locked.current = true;
    setBusy(true);
    let stream;
    notify('请允许使用麦克风。');
    try {
      stream = await requestMedia({ audio: true });
      if (!latest.current) { release(stream); return; }
      const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 64000 });
      const parts = [];
      const at = Date.now();
      rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      const done = new Promise(resolve => {
        rec.onstop = () => {
          release(stream);
          clearInterval(timer.current);
          recorder.current = null;
          setRecording(false);
          const blob = new Blob(parts, { type: (rec.mimeType || parts[0]?.type || type || '').split(';')[0] });
          if (blob.size && blob.size <= 6 * 1024 * 1024 && ['audio/mp4','audio/webm','audio/ogg'].includes(blob.type)) {
            update({ files: [...latest.current.files, { kind: 'audio', at, end: Date.now(), blob }] });
          } else notify('录音为空、过大或格式不可用，请重录或输入文字。');
          resolve();
        };
      });
      rec.start(1000);
      recorder.current = { rec, stream, done };
      setRecording(true);
      tick(0);
      notify(speech.listening ? '请口述现象，然后单独说“结束记录”。' : '正在录音。开启语音可尝试同步转写，或结束后手动填写。');
      timer.current = setInterval(() => {
        const seconds = Math.floor((Date.now() - at) / 1000);
        tick(seconds);
        if (seconds >= 120) stopRecording();
      }, 500);
    } catch {
      release(stream);
      notify('无法录音，请检查麦克风权限和 HTTPS，仍可输入文字、添加照片。');
    } finally { setBusy(false); locked.current = false; }
  }
  async function stopRecording() {
    const active = recorder.current;
    if (active?.rec.state === 'recording') active.rec.stop();
    await active?.done;
  }
  async function photo(file) {
    if (locked.current || !begin()) return;
    if (latest.current.files.filter(f => f.kind === 'photo').length >= 4) return notify('最多添加 4 张照片。');
    locked.current = true;
    setBusy(true);
    notify('正在处理照片…');
    try {
      const { canvas, at } = file ? { at: Date.now(), canvas: await imageCanvas(file) } : await takePhoto();
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!blob?.size || blob.size > 3 * 1024 * 1024) throw new Error();
      update({ files: [...latest.current.files, { kind: 'photo', blob, at, imported: !!file }] });
      notify('照片已添加，请核对画面。');
    } catch { notify('无法直接拍照，请使用下方“相机或相册”手动添加。'); }
    finally { setBusy(false); locked.current = false; }
  }

  async function finish(pending) {
    if (locked.current || finishing.current || !latest.current) return;
    finishing.current = true;
    setSaving(true);
    speech.stop();
    try {
      await stopRecording();
      await saveCapture({ ...latest.current, pending });
      change(null);
      notify('');
      setToast({ message: pending ? '已加入本机待同步列表' : '已存入本机草稿箱', type: 'success' });
      if (pending) syncCaptures();
    } catch { notify('未能保存，请检查本机存储空间后重试。'); }
    finally { setSaving(false); finishing.current = false; }
  }
  function control(command, text) {
    if (paused || finishing.current) return;
    const name = command?.[0];
    if (!name) {
      if (latest.current && recorder.current) update({ description: (latest.current.description + text).slice(0,4000) });
      else notify('未匹配指令，请查看指令指南。');
      return;
    }
    if (locked.current) return notify('设备忙，请稍后重复指令。');
    if (name === '拍照' || (name === '补充证据' && latest.current)) return photo();
    if (latest.current) {
      if (name === '取消记录') return finish(false);
      if (name === '结束记录') { stopRecording(); speech.stop(); notify('请核对文字和附件，确认后提交。'); return; }
      return notify('请先结束并保存当前记录。');
    }
    if (name === '记录问题') return record();
    if (name === '下一项') return next();
    if (name === '保存测试') return save();
    const type = { '开始测试': 'start', '车辆执行': 'car', 'App反馈': 'app' }[name];
    if (!type || (type === 'car' && (activeCase.type !== 'timing' || activeCase.hideCarExec)) ||
      (type === 'app' && !['timing','query'].includes(activeCase.type))) return notify('此指令不适用于当前状态。');
    mark(type);
    notify('已标记 · ' + name);
  }

  const mic = <button disabled={saving} onClick={speech.listening ? speech.stop : speech.start}
    className={'flex items-center justify-center gap-1 rounded-xl px-3 py-2 font-bold ' + (speech.listening ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700')}>
    <Mic size={15}/>{speech.listening ? '关闭语音' : '开启语音'}
  </button>;
  return <div className="mx-5 mt-2 px-3 py-2 bg-blue-50 dark:bg-blue-950/50 rounded-2xl text-xs shrink-0">
    <div className="flex items-center justify-between">
      <b className="text-blue-700 dark:text-blue-200">智能测试助手</b>
      <GuideButton onOpen={speech.stop}/>
      <button className="flex items-center gap-1 py-1" onClick={() => showInbox(true)}><Inbox size={15}/>本机记录 {items.length}</button>
    </div>
    <div className="flex gap-2 mt-1">
      {mic}
      <button className="flex-1 rounded-xl bg-blue-600 text-white font-bold" onClick={record}>记录问题</button>
      <button className="px-2 text-blue-600 dark:text-blue-200" aria-label="拍照取证" onClick={() => photo()}><Camera size={19}/></button>
    </div>
    <p role="status" className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">{message || '开启语音后，浏览器可能联网识别语音。'}</p>
    {inbox && <AssistantSheet title="本机记录" close={() => showInbox(false)}>
      <p>仅确认过的记录会自动上传。草稿保留在此浏览器。</p>
      {items.length === 0 && <p>暂无草稿或待同步记录。</p>}
      {items.map(item => <div key={item.id} className="border rounded-xl p-3 space-y-2">
        <b>{item.title} · {item.pending ? '待同步' : '草稿'}</b>
        <p className="text-xs">{item.vin} {beijing(item.mark)}</p>
        <p className="break-words">{item.description || '待填写描述'}</p>
        {item.pending ? <>
          <p>{item.error}</p><button className={secondary} onClick={syncCaptures}>重试同步</button>
        </> : <div className="flex justify-between">
          <button className={primary} onClick={() => { showInbox(false); change(item); notify('已恢复原用例草稿。'); }}>继续编辑</button>
          <button className="text-red-500" onClick={() => { if (window.confirm('永久删除这条本机草稿？')) removeCapture(item.id); }}>删除</button>
        </div>}
      </div>)}
    </AssistantSheet>}
    {draft && <AssistantSheet title="问题取证" close={() => finish(false)}>
      <div><b>{draft.title}</b><p className="text-xs">{draft.vin}</p></div>
      <Timeline timing={draft}/>
      <div className="flex items-center justify-between gap-2 text-xs">
        {mic}
        {recording ? <button className="flex gap-1 items-center rounded-xl p-2 bg-red-100 text-red-700" onClick={stopRecording}>
          <Square size={14}/>结束记录 · {elapsed}s / 120s</button> :
          !draft.files.some(f => f.kind === 'audio') && <button disabled={busy || saving} className={secondary} onClick={record}>开始录音</button>}
      </div>
      <p className="text-xs text-blue-600 dark:text-blue-300" role="status">{message}</p>
      <textarea aria-label="问题描述" rows={3} maxLength={4000} value={draft.description}
        placeholder="核对语音转写或手动填写问题现象" className="w-full bg-transparent border rounded-xl p-3 text-base"
        disabled={saving} onChange={e => update({ description: e.target.value })}/>
      {draft.files.map((f, i) => <div key={f.at}>
        <MediaPreview blob={f.blob}/>
        <button disabled={busy || saving} className="text-xs text-red-500 py-2" onClick={() => update({ files: draft.files.filter(x => x !== f) })}>移除附件 {i+1}</button>
      </div>)}
      <div className="flex gap-2 text-xs">
        <button disabled={busy || saving} className={secondary} onClick={() => photo()}>拍照</button>
        <label className={secondary + ' cursor-pointer'}>相机或相册<input className="sr-only" type="file" accept="image/*" disabled={busy || saving} onChange={e => {
          if (e.target.files[0]) photo(e.target.files[0]);
          e.target.value = '';
        }}/></label>
      </div>
      <div className="flex justify-between gap-2">
        <button disabled={busy || saving} className={secondary} onClick={() => finish(false)}>存为草稿</button>
        <button disabled={busy || saving || recording || !draft.description.trim()} className={primary + ' flex-1'} onClick={() => finish(true)}>确认提交缺陷</button>
      </div>
    </AssistantSheet>}
  </div>;
}
