// cat-vad.js — energy VAD with a rolling noise floor, hysteresis and a hangover (spec 5a). Pure: feed it audio chunks, get segments.
// A call starts when RMS stays above floor x 3 for 3 chunks, ends after 250 ms under floor x 2, keeps 150 ms of pre-roll,
// drops anything under 120 ms and splits at 3 s. The floor is the median RMS of the last 3 s of quiet.
export class Segmenter {
  constructor(sr, { startX = 3, endX = 2, startFrames = 3, hangMs = 250, preMs = 150, minMs = 120, maxMs = 3000, floorS = 3 } = {}) {
    Object.assign(this, { sr, startX, endX, startFrames, hangMs, preMs, minMs, maxMs, floorS });
    this.quiet = []; this.pre = []; this.cur = null; this.hot = 0; this.below = 0; this.t = 0;
  }
  floor() {
    if (!this.quiet.length) return 1e-3;
    const s = [...this.quiet].sort((a, b) => a - b);
    return Math.max(s[s.length >> 1], 2e-4);
  }
  push(chunk) {
    const ms = (chunk.length / this.sr) * 1000, out = [];
    let e = 0; for (let i = 0; i < chunk.length; i++) e += chunk[i] * chunk[i];
    const rms = Math.sqrt(e / chunk.length), fl = this.floor();
    this.t += ms / 1000;
    if (!this.cur) {
      this.pre.push({ chunk, ms }); let keep = 0; for (let i = this.pre.length - 1; i >= 0 && keep < this.preMs; i--) keep += this.pre[i].ms;
      while (this.pre.length > 1 && this.pre.reduce((a, p) => a + p.ms, 0) - this.pre[0].ms >= this.preMs) this.pre.shift();
      if (rms > fl * this.startX) this.hot++; else { this.hot = 0; this.quiet.push(rms); const keepN = Math.ceil((this.floorS * 1000) / ms); if (this.quiet.length > keepN) this.quiet.shift(); }
      if (this.hot >= this.startFrames) { this.cur = { chunks: this.pre.map((p) => p.chunk), ms: this.pre.reduce((a, p) => a + p.ms, 0), start: this.t }; this.pre = []; this.below = 0; this.hot = 0; }
      return out;
    }
    this.cur.chunks.push(chunk); this.cur.ms += ms;
    this.below = rms < fl * this.endX ? this.below + ms : 0;
    if (this.below >= this.hangMs || this.cur.ms >= this.maxMs) { const s = this.finish(); if (s) out.push(s); }
    return out;
  }
  finish() {
    const c = this.cur; this.cur = null; this.below = 0;
    if (!c || c.ms - this.below < this.minMs) return null;
    let n = 0; for (const k of c.chunks) n += k.length;
    const data = new Float32Array(n); let o = 0; for (const k of c.chunks) { data.set(k, o); o += k.length; }
    return { data, start: c.start, ms: c.ms };
  }
}
