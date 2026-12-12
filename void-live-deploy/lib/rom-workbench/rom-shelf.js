// verse-rom-workbench: local ROM shelf (IndexedDB-backed, 100% client-side).
// ROM bytes never leave the browser.

export const SHELF_DB = 'verse-rom-shelf';
export const SHELF_STORE = 'roms';

export function createShelfItem({ id, name, coreId, size, bytes, shader = 'claymation', websr = 'off', lastPlayed = null } = {}) {
  return {
    id: id || (name + '::' + coreId),
    name,
    coreId,
    size,
    bytes: bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []),
    shader,
    websr,
    lastPlayed: lastPlayed || new Date().toISOString(),
    createdAt: new Date().toISOString()
  };
}

export function validateShelfItem(item) {
  const errors = [];
  if (!item || typeof item !== 'object') return { ok: false, errors: ['not an object'] };
  if (typeof item.id !== 'string' || !item.id) errors.push('id required');
  if (typeof item.name !== 'string' || !item.name) errors.push('name required');
  if (typeof item.coreId !== 'string' || !item.coreId) errors.push('coreId required');
  if (typeof item.size !== 'number' || item.size <= 0) errors.push('size invalid');
  if (!(item.bytes instanceof Uint8Array)) errors.push('bytes must be Uint8Array');
  if (typeof item.shader !== 'string') errors.push('shader invalid');
  if (typeof item.websr !== 'string') errors.push('websr invalid');
  return { ok: errors.length === 0, errors };
}

// In-memory fallback store (used when IndexedDB is unavailable, e.g. tests/node).
export class MemoryShelfStore {
  constructor() { this.items = new Map(); }
  async put(item) {
    const v = validateShelfItem(item);
    if (!v.ok) throw new Error(v.errors.join(', '));
    this.items.set(item.id, { ...item, bytes: new Uint8Array(item.bytes) });
    return item.id;
  }
  async get(id) { const it = this.items.get(id); return it ? { ...it, bytes: new Uint8Array(it.bytes) } : null; }
  async list() { return [...this.items.values()].map((it) => ({ ...it, bytes: new Uint8Array(it.bytes) })); }
  async delete(id) { this.items.delete(id); }
  async rename(id, newName) {
    const it = this.items.get(id);
    if (!it) throw new Error('not found');
    it.name = newName;
    this.items.set(id, it);
  }
  async updatePreset(id, { shader, websr } = {}) {
    const it = this.items.get(id);
    if (!it) throw new Error('not found');
    if (shader !== undefined) it.shader = shader;
    if (websr !== undefined) it.websr = websr;
    it.lastPlayed = new Date().toISOString();
    this.items.set(id, it);
  }
  async touch(id) {
    const it = this.items.get(id);
    if (it) { it.lastPlayed = new Date().toISOString(); this.items.set(id, it); }
  }
}

export class ShelfStore {
  constructor() {
    this.memory = new MemoryShelfStore();
    this.useIndexedDB = typeof indexedDB !== 'undefined';
  }
  async _db() {
    if (!this.useIndexedDB) return null;
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(SHELF_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SHELF_STORE)) {
          db.createObjectStore(SHELF_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async put(item) {
    const v = validateShelfItem(item);
    if (!v.ok) throw new Error(v.errors.join(', '));
    if (!this.useIndexedDB) return this.memory.put(item);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SHELF_STORE, 'readwrite');
      const store = tx.objectStore(SHELF_STORE);
      // store bytes as ArrayBuffer
      const rec = { ...item, bytes: item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength) };
      const r = store.put(rec);
      r.onsuccess = () => resolve(item.id);
      r.onerror = () => reject(r.error);
    });
  }
  async get(id) {
    if (!this.useIndexedDB) return this.memory.get(id);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SHELF_STORE, 'readonly');
      const store = tx.objectStore(SHELF_STORE);
      const r = store.get(id);
      r.onsuccess = () => {
        const rec = r.result;
        if (!rec) return resolve(null);
        resolve({ ...rec, bytes: new Uint8Array(rec.bytes) });
      };
      r.onerror = () => reject(r.error);
    });
  }
  async list() {
    if (!this.useIndexedDB) return this.memory.list();
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SHELF_STORE, 'readonly');
      const store = tx.objectStore(SHELF_STORE);
      const r = store.getAll();
      r.onsuccess = () => resolve((r.result || []).map((rec) => ({ ...rec, bytes: new Uint8Array(rec.bytes) })));
      r.onerror = () => reject(r.error);
    });
  }
  async delete(id) {
    if (!this.useIndexedDB) return this.memory.delete(id);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(SHELF_STORE, 'readwrite');
      const store = tx.objectStore(SHELF_STORE);
      const r = store.delete(id);
      r.onsuccess = () => resolve();
      r.onerror = () => reject(r.error);
    });
  }
  async rename(id, newName) {
    if (!this.useIndexedDB) return this.memory.rename(id, newName);
    const it = await this.get(id);
    if (!it) throw new Error('not found');
    it.name = newName;
    await this.put(it);
  }
  async updatePreset(id, { shader, websr } = {}) {
    if (!this.useIndexedDB) return this.memory.updatePreset(id, { shader, websr });
    const it = await this.get(id);
    if (!it) throw new Error('not found');
    if (shader !== undefined) it.shader = shader;
    if (websr !== undefined) it.websr = websr;
    it.lastPlayed = new Date().toISOString();
    await this.put(it);
  }
  async touch(id) {
    if (!this.useIndexedDB) return this.memory.touch(id);
    const it = await this.get(id);
    if (it) { it.lastPlayed = new Date().toISOString(); await this.put(it); }
  }
}
