import { useRef, useState, useEffect } from 'react';
import { ScanLine, Camera, Image } from 'lucide-react';
import AssistantSheet, { MediaPreview } from './AssistantSheet.jsx';
import { scanVin } from '../utils/scanVin.js';
import { findVin } from '../utils/assistant.js';

export default function VinScanner({ onApply }) {
  const [open, show] = useState(false);
  const [file, preview] = useState(null);
  const [vin, edit] = useState('');
  const [message, status] = useState('');
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  function close() {
    request.current?.abort();
    show(false); preview(null); edit(''); status('');
  }
  async function select(e) {
    const image = e.target.files[0];
    e.target.value = '';
    if (!image) return;
    request.current?.abort();
    const controller = request.current = new AbortController();
    preview(image); edit(''); status('正在本机识别条码和文字…');
    const timer = setTimeout(() => {
      controller.abort();
      status('识别超时，请重拍或手动填写。');
    }, 45000);
    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    try {
      const value = await scanVin(image, controller.signal);
      if (!controller.signal.aborted) {
        edit(value);
        status(value ? '请对照原图逐位核对，尤其注意 0、8 和 B。' : '未识别到完整 VIN，请靠近重拍或手动填写。');
      }
    } catch {
      if (!controller.signal.aborted) status('识别不可用，请重拍或手动填写。');
    } finally { clearTimeout(timer); }
  }
  const valid = vin.length === 17 && findVin(vin) === vin;
  return <>
    <button className="ml-2 -mr-2 p-2 text-blue-600 bg-blue-50 dark:bg-blue-950 rounded-lg" aria-label="扫描 VIN" onClick={() => show(true)}><ScanLine size={19}/></button>
    {open && <AssistantSheet title="扫描车辆 VIN" close={close}>
      <p>将前挡风玻璃下方或车门铭牌的 17 位 VIN 或条码横向拍清，避开反光。照片仅在本机识别。</p>
      {file && <MediaPreview blob={file}/>}
      <div className="flex gap-2">
        {['拍照扫描','选择相册'].map((label,i) => <label key={label} className="cursor-pointer flex flex-1 justify-center gap-2 items-center py-3 rounded-xl bg-blue-50 text-blue-700 font-bold">
          {i ? <Image size={18}/> : <Camera size={18}/>}{label}
          <input type="file" className="sr-only" capture={i ? undefined : 'environment'} accept="image/*" onChange={select}/>
        </label>)}
      </div>
      <p role="status">{message}</p>
      <input aria-label="核对 VIN" value={vin} onChange={e => { request.current?.abort(); status('请输入 17 位字母和数字，不含 I、O、Q。'); edit(e.target.value.toUpperCase().replace(/\s/g, '')); }}
        className="w-full border rounded-xl p-3 font-mono text-lg tracking-wide bg-transparent" placeholder="核对或输入 17 位 VIN"/>
      <button disabled={!valid} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold disabled:opacity-40" onClick={() => { onApply(vin); close(); }}>确认填入 VIN</button>
    </AssistantSheet>}
  </>;
}
