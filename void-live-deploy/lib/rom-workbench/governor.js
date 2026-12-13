// verse-rom-workbench: keeps Real-Life running smoothly on a phone. It watches how long frames take and lowers the picture size one step at a time
// (4x, 3x, 2x the emulator frame); if even 2x is too slow it says to hand over to Real-Life Lite, the cheap single-pass shader.
export const SCALES = [4, 3, 2];
export const isPhone = (nav = globalThis.navigator, win = globalThis) => {
  const coarse = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
  return coarse || /Android|iPhone|iPad|Mobile/i.test((nav && nav.userAgent) || '');
};

export class Governor {
  // slowMs: a frame average above this is too slow (about 40 frames a second); warm: frames ignored after any change (the new size compiles and settles)
  constructor({ start = 4, slowMs = 25, window = 45, warm = 20 } = {}) {
    this.scale = SCALES.includes(start) ? start : 4;
    this.slowMs = slowMs; this.window = window; this.warm = warm;
    this.lite = false;
    this.reset();
  }
  reset() { this.n = 0; this.sum = 0; this.skip = this.warm; }
  // dt: milliseconds since the last frame. Returns 'down' (scale lowered), 'lite' (hand over to the cheap shader) or null.
  push(dt) {
    if (this.lite || !(dt > 0) || dt > 250) { if (dt > 250) this.skip = this.warm; return null; } // a hidden tab or a stall says nothing about speed
    if (this.skip > 0) { this.skip--; return null; }
    this.n++; this.sum += dt;
    if (this.n < this.window) return null;
    const avg = this.sum / this.n;
    this.reset();
    if (avg <= this.slowMs) return null;
    const next = SCALES[SCALES.indexOf(this.scale) + 1];
    if (next) { this.scale = next; return 'down'; }
    this.lite = true;
    return 'lite';
  }
}
