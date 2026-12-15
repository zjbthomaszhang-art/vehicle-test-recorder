import { useRef, useState, useEffect } from 'react';
import { ScanLine, Camera, Image } from 'lucide-react';
import AssistantSheet, { MediaPreview } from './AssistantSheet.jsx';
import { scanVin } from '../utils/scanVin.js';
import { startVinCamera } from '../utils/liveVin.js';
import { isVinCandidate } from '../utils/assistant.js';

export default function VinScanner({ onApply }) {
  const [mode, setMode] = useState('closed');
  const video = useRef(null);
  const live = mode === 'live';
  const [file, preview] = useState(null);
  const [vin, edit] = useState('');
  const [message, status] = useState('');
  const [refocus, setRefocus] = useState(null);
  const [focusFeedback, setFocusFeedback] = useState('');
  const focusing = useRef(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!live) return;
    const controller = request.current = new AbortController();
    startVinCamera(video.current, controller.signal, {
      status,
      onFocus: action => setRefocus(() => action),
      match(value, source, blob) {
        controller.abort();
        setMode('review');
        preview(blob);
        edit(value);
        status('已识别' + source + '，请逐位核对后确认。');
      },
      fail(message) {
        controller.abort();
        setMode('review');
        status(message);
      }
    });
    return () => controller.abort();
  }, [live]);
  function start() {
    request.current?.abort();
    setRefocus(null);
    setFocusFeedback('');
    focusing.current = false;
    preview(null); edit(''); status('正在打开摄像头，请允许使用相机…');
    setMode('live');
  }
  async function focusCamera() {
    if (focusing.current) return;
    const signal = request.current.signal;
    focusing.current = true;
    setFocusFeedback('正在请求对焦…');
    try {
      await refocus();
      if (!signal.aborted) setFocusFeedback('请稳住手机，等文字清晰后再移动。');
    } catch {
      if (!signal.aborted) setFocusFeedback('对焦请求未成功，请稍微拉远手机。');
    } finally {
      if (!signal.aborted) focusing.current = false;
    }
  }
  function manual() {
    request.current?.abort();
    setMode('review');
    status('请输入 17 位字母和数字，末 4 位为数字，不含 I、O、Q。');
  }
  function close() {
    request.current?.abort();
    setMode('closed'); preview(null); edit(''); status('');
  }
  async function select(e) {
    const image = e.target.files[0];
    e.target.value = '';
    if (!image) return;
    request.current?.abort();
    setMode('review');
    const controller = request.current = new AbortController();
    preview(image); edit(''); status('正在本机识别条码和文字…');
    const timer = setTimeout(() => {
      controller.abort();
      status('识别超时，请重拍或手动填写。');
    }, 45000);
    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    try {
      const result = await scanVin(image, controller.signal);
      if (!controller.signal.aborted) {
        const { candidates, source, unrelatedCode } = result;
        if (candidates.length === 1) {
          edit(candidates[0]);
          status('识别来源为' + source + '，请逐位核对后确认。');
        } else if (candidates.length > 1) {
          status('发现多个 VIN，请只拍目标车辆的 VIN 或手动输入。');
        } else {
          status((unrelatedCode ? '码中未找到 VIN。' : '未识别到有效 VIN。') + '请靠近拍清单个码或整行车架号。');
        }
      }
    } catch {
      if (!controller.signal.aborted) status('识别不可用，请重拍或手动填写。');
    } finally { clearTimeout(timer); }
  }
  const valid = isVinCandidate(vin);
  return <>
    <button className="ml-2 -mr-2 p-2 text-blue-600 bg-blue-50 dark:bg-blue-950 rounded-lg" aria-label="扫描 VIN" onClick={start}><ScanLine size={19}/></button>
    {mode !== 'closed' && <AssistantSheet title="扫描车辆 VIN" close={close}>
      {live && <div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-slate-950">
        <video ref={video} autoPlay muted playsInline aria-label="VIN 实时取景" className="block w-full h-full object-cover"/>
        <span className="absolute top-3 left-3 flex items-center gap-1.5 text-xs text-white px-2 py-1 rounded-full bg-black/55">
          <span className="w-2 h-2 rounded-full bg-emerald-400"/>实时扫描
        </span>
        <div className="absolute inset-x-[3%] inset-y-[34%] rounded-lg border-2 border-sky-400 shadow-[0_0_0_100vmax_rgba(0,0,0,0.16)]"/>
        <p className="absolute bottom-2 inset-x-0 text-center text-white text-xs drop-shadow-md">自动识别 · 无需拍照</p>
      </div>}
      {file && <MediaPreview blob={file}/>}
      <p role="status" className="text-sm leading-5">{message}</p>
      <div className="flex gap-2">
        <button className="flex flex-1 justify-center gap-2 items-center py-3 rounded-xl bg-blue-50 text-blue-700 font-bold" onClick={live ? manual : start}>
          {live ? '手动输入' : <><Camera size={18}/>重新扫描</>}
        </button>
        <label className="cursor-pointer flex flex-1 justify-center gap-2 items-center py-3 rounded-xl bg-blue-50 text-blue-700 font-bold focus-within:ring-2">
          <Image size={18}/>选择相册
          <input type="file" className="sr-only" accept="image/*" onClick={() => {
            if (live) { request.current?.abort(); setMode('review'); status('选择一张 VIN 照片，或点“重新扫描”。'); }
          }} onChange={select}/>
        </label>
      </div>
      {live ? <div className="flex items-center justify-between gap-3 text-xs">
        <p className="text-slate-500 dark:text-slate-400" aria-live="polite">{focusFeedback || '画面模糊时，稍微拉远手机再保持稳定。'}</p>
        {refocus && <button type="button" className="shrink-0 rounded-lg px-3 py-2 bg-blue-50 text-blue-700 font-semibold" onClick={focusCamera}>重新对焦</button>}
      </div> : <>
        <input aria-label="核对 VIN" value={vin} onChange={e => { manual(); edit(e.target.value.toUpperCase().replace(/\s/g, '')); }}
          className="w-full border rounded-xl p-3 font-mono text-lg tracking-wide bg-transparent" placeholder="核对或输入 17 位 VIN"/>
        <button disabled={!valid} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold disabled:opacity-40" onClick={() => { onApply(vin); close(); }}>确认填入 VIN</button>
      </>}
    </AssistantSheet>}
  </>;
}
