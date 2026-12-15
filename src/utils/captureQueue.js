import { API_BASE } from '../constants.js';
import { uuid } from './assistant.js';

export function deviceKey() {
  const name = 'vehicle-lab-evidence-key';
  if (!localStorage.getItem(name)) localStorage.setItem(name, uuid());
  return localStorage.getItem(name);
}

let database;
async function transaction(operation, write = false) {
  if (!database) database = new Promise((resolve, reject) => {
    const req = indexedDB.open('VehicleLab_Captures', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('events', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('events', write ? 'readwrite' : 'readonly');
    const request = operation(tx.objectStore('events'));
    tx.oncomplete = () => {
      if (write) window.dispatchEvent(new Event('captures-changed'));
      resolve(request.result);
    };
    tx.onabort = () => reject(tx.error);
  });
}

export const saveCapture = item => transaction(store => store.put(item), true);
export const listCaptures = () => transaction(store => store.getAll());
export const removeCapture = id => transaction(store => store.delete(id), true);

async function upload(item) {
  const form = new FormData();
  const files = item.files.map(({ blob, ...metadata }) => {
    form.append('files', blob);
    return metadata;
  });
  form.append('meta', JSON.stringify({ ...item, files }));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(API_BASE + '/captures', {
      method: 'POST', body: form, headers: { 'X-Capture-Key': deviceKey() }, signal: controller.signal
    });
    const bug = await res.json().catch(() => null);
    if (!res.ok || bug?.capture_id !== item.id) throw new Error(bug?.error || '上传失败，等待重试');
    await removeCapture(item.id);
    window.dispatchEvent(new CustomEvent('capture-synced', { detail: { bug, clientSessionId: item.clientSessionId } }));
  } catch (e) {
    await saveCapture({ ...item, error: e.message });
  } finally { clearTimeout(timer); }
}

let syncing = Promise.resolve();
export function syncCaptures() {
  syncing = syncing.then(async () => {
    if (!navigator.onLine) return;
    for (const item of await listCaptures()) {
      if (item.pending) await upload(item);
    }
  }).catch(() => console.warn('本机取证队列暂不可用'));
  return syncing;
}
