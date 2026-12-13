// cat-store.js — IndexedDB device storage for Verse Cat Translator. Pure-ish (uses IndexedDB when available).

export const DB_NAME = 'verse-cat';
export const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('cats')) {
        const s = db.createObjectStore('cats', { keyPath: 'id' });
        s.createIndex('byUpdated', 'updated');
      }
      if (!db.objectStoreNames.contains('clips')) {
        const s = db.createObjectStore('clips', { keyPath: 'id' });
        s.createIndex('byCat', 'catId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class CatStore {
  constructor() {
    this.db = null;
    this.ready = this._init();
    this.memCats = new Map();
    this.memClips = new Map();
  }
  async _init() { try { this.db = await openDb(); } catch (e) { this.db = null; } }
  async _ensure() { await this.ready; }

  async putCat(cat) {
    await this._ensure();
    if (!this.db) { this.memCats.set(cat.id, { ...cat }); return; }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('cats', 'readwrite');
      const r = tx.objectStore('cats').put(cat);
      r.onsuccess = () => resolve();
      r.onerror = () => reject(r.error);
    });
  }
  async getCat(id) {
    await this._ensure();
    if (!this.db) return this.memCats.get(id) || null;
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('cats', 'readonly');
      const r = tx.objectStore('cats').get(id);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    });
  }
  async listCats() {
    await this._ensure();
    if (!this.db) return [...this.memCats.values()];
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('cats', 'readonly');
      const r = tx.objectStore('cats').getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    });
  }
  async deleteCat(id) {
    await this._ensure();
    if (!this.db) { this.memCats.delete(id); return; }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('cats', 'readwrite');
      const r = tx.objectStore('cats').delete(id);
      r.onsuccess = () => resolve();
      r.onerror = () => reject(r.error);
    });
  }

  async putClip(clip) {
    await this._ensure();
    if (!this.db) { this.memClips.set(clip.id, { ...clip }); return; }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('clips', 'readwrite');
      const r = tx.objectStore('clips').put(clip);
      r.onsuccess = () => resolve();
      r.onerror = () => reject(r.error);
    });
  }
  async getClip(id) {
    await this._ensure();
    if (!this.db) return this.memClips.get(id) || null;
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('clips', 'readonly');
      const r = tx.objectStore('clips').get(id);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => reject(r.error);
    });
  }
  async listClips(catId) {
    await this._ensure();
    if (!this.db) return [...this.memClips.values()].filter((c) => !catId || c.catId === catId);
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('clips', 'readonly');
      const store = tx.objectStore('clips');
      const r = catId ? store.index('byCat').getAll(catId) : store.getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    });
  }
  async deleteClip(id) {
    await this._ensure();
    if (!this.db) { this.memClips.delete(id); return; }
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('clips', 'readwrite');
      const r = tx.objectStore('clips').delete(id);
      r.onsuccess = () => resolve();
      r.onerror = () => reject(r.error);
    });
  }
}
