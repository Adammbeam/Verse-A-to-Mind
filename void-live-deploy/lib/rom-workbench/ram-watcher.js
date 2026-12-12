// verse-rom-workbench: live RAM/value watcher (find / freeze / tweak).

export class RamWatcher {
  constructor(memory) {
    this.memory = memory instanceof Uint8Array ? memory : new Uint8Array(memory || 0);
    this.frozen = new Map(); // address -> value
  }

  size() { return this.memory.length; }

  read(addr) {
    if (addr < 0 || addr >= this.memory.length) throw new Error('out of range');
    return this.memory[addr];
  }

  write(addr, value) {
    if (addr < 0 || addr >= this.memory.length) throw new Error('out of range');
    if (this.frozen.has(addr)) return false; // frozen: ignore writes
    this.memory[addr] = value & 0xff;
    return true;
  }

  find(value, { width = 1, start = 0 } = {}) {
    const v = value & 0xff;
    const out = [];
    if (width === 1) {
      for (let i = start; i < this.memory.length; i++) if (this.memory[i] === v) out.push(i);
    } else if (width === 2) {
      for (let i = start; i + 1 < this.memory.length; i++) {
        const w = this.memory[i] | (this.memory[i + 1] << 8);
        if (w === (value & 0xffff)) out.push(i);
      }
    }
    return out;
  }

  freeze(addr, value) {
    if (addr < 0 || addr >= this.memory.length) throw new Error('out of range');
    const v = (value === undefined ? this.memory[addr] : value) & 0xff;
    this.frozen.set(addr, v);
    this.memory[addr] = v;
    return v;
  }

  unfreeze(addr) {
    this.frozen.delete(addr);
  }

  isFrozen(addr) { return this.frozen.has(addr); }

  tweak(addr, value) {
    if (addr < 0 || addr >= this.memory.length) throw new Error('out of range');
    const v = value & 0xff;
    this.memory[addr] = v;
    if (this.frozen.has(addr)) this.frozen.set(addr, v);
    return v;
  }

  tick() {
    for (const [addr, value] of this.frozen) {
      this.memory[addr] = value;
    }
  }
}

export function findAddresses(memory, value) {
  const w = new RamWatcher(memory instanceof Uint8Array ? memory : new Uint8Array(memory));
  return w.find(value);
}
