import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function AssistantSheet({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(
    <dialog ref={ref} onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => e.stopPropagation()}
      className="m-auto p-0 w-[94vw] max-w-md max-h-[88dvh] rounded-3xl shadow-2xl bg-white text-slate-800 dark:text-slate-100 dark:bg-slate-900 backdrop:bg-slate-950/50 overscroll-contain">
      <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 flex items-center justify-between p-4 border-b dark:border-slate-700">
        <h2 className="text-base font-bold">{title}</h2>
        <button aria-label="关闭" className="p-2 rounded-full bg-slate-100 dark:bg-slate-800" onClick={close}><X size={18}/></button>
      </div>
      <section className="p-4 space-y-3 text-sm leading-relaxed">{children}</section>
    </dialog>, document.body);
}

export function MediaPreview({ blob }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  if (!url) return null;
  return blob.type.startsWith('audio/') ? <audio className="w-full" controls src={url}/> :
    <img className="w-full max-h-64 rounded-xl object-contain bg-slate-100" alt="照片预览" src={url}/>;
}
