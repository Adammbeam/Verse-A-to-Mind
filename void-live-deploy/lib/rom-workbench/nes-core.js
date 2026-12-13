// verse-rom-workbench: the NES core. jsnes, the same vendored build /nes/ plays, so the workbench and /nes/ run one emulator.
// Frames come out as RGBA pixels ready for a texture; RAM (the 2 KB of CPU memory) is read and written for the watcher.
export const JSNES_SRC = '/nes/vendor/jsnes.min.js';
export const W = 256, H = 240;
let loading = null;
export function loadJsnes(src = JSNES_SRC) {
  if (globalThis.jsnes) return Promise.resolve(globalThis.jsnes);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve(globalThis.jsnes);
      s.onerror = () => { loading = null; reject(new Error('jsnes did not load')); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

const binary = (bytes) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return out;
};

export class NesCore {
  constructor(jsnes, { onFrame = () => {}, onError = () => {} } = {}) {
    this.jsnes = jsnes;
    this.pixels = new Uint32Array(W * H);
    this.frames = 0;
    this.speed = 1;
    this.loaded = false;
    this.ram = new Uint8Array(0x800);
    this.nes = new jsnes.NES({
      onFrame: (fb) => {
        for (let i = 0; i < W * H; i++) this.pixels[i] = 0xff000000 | fb[i];
        this.frames++;
        onFrame(this.pixels);
      },
      onAudioSample: () => {},
      onStatusUpdate: () => {},
      onError
    });
  }
  load(bytes) {
    this.nes.loadROM(binary(bytes));
    this.loaded = true;
    this.frames = 0;
  }
  frame() {
    if (!this.loaded) return;
    for (let i = 0; i < this.speed; i++) this.nes.frame();
  }
  reset() { if (this.loaded) this.nes.reset(); }
  button(name, down) {
    const b = this.jsnes.Controller['BUTTON_' + name];
    if (b === undefined) return;
    if (down) this.nes.buttonDown(1, b); else this.nes.buttonUp(1, b);
  }
  saveState() { return structuredClone(this.nes.toJSON()); }
  loadState(state) { this.nes.fromJSON(structuredClone(state)); }
  // the watcher works on a 2 KB copy: pull it in before the watcher looks, push the addresses it holds back after
  pullRam() { const m = this.nes.cpu.mem; for (let i = 0; i < 0x800; i++) this.ram[i] = m[i] & 0xff; return this.ram; }
  pushRam(addrs) { const m = this.nes.cpu.mem; for (const a of addrs) m[a] = this.ram[a]; }
}
