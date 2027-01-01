import { StorageAdapter, MemoryStorageAdapter } from './storageAdapter.js';
const PREFIX = 'mroyale:';
export class LocalStorageAdapter extends StorageAdapter {
  async get(key) { const raw = localStorage.getItem(PREFIX + key); return raw ? JSON.parse(raw) : null; }
  async set(key, value) { localStorage.setItem(PREFIX + key, JSON.stringify(value)); }
  async remove(key) { localStorage.removeItem(PREFIX + key); }
  async list() { return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)); }
}
// Devuelve el mejor adaptador disponible.
export function createDefaultAdapter() {
  try { const t = '__t'; localStorage.setItem(t, '1'); localStorage.removeItem(t); return new LocalStorageAdapter(); }
  catch { console.warn('localStorage no disponible: usando memoria'); return new MemoryStorageAdapter(); }
}
