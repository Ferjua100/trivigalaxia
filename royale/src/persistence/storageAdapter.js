// Interfaz de almacenamiento. Cualquier backend (localStorage, IndexedDB, servidor) implementa estos métodos.
export class StorageAdapter {
  async get(key) { throw new Error('not implemented'); }
  async set(key, value) { throw new Error('not implemented'); }
  async remove(key) { throw new Error('not implemented'); }
  async list() { throw new Error('not implemented'); }
}
// Adaptador en memoria (pruebas / navegadores con almacenamiento bloqueado).
export class MemoryStorageAdapter extends StorageAdapter {
  constructor() { super(); this.map = new Map(); }
  async get(k) { return this.map.has(k) ? JSON.parse(this.map.get(k)) : null; }
  async set(k, v) { this.map.set(k, JSON.stringify(v)); }
  async remove(k) { this.map.delete(k); }
  async list() { return [...this.map.keys()]; }
}
