// lib/echo-bed-worklet.js: plays a room's bed for as long as the room is open (an AudioWorklet). It runs the same lib/echo-bed.js the tests run: two seeded beds, left and right.
import { createBedStream } from './echo-bed.js';
class EchoBed extends AudioWorkletProcessor {
  constructor() {
    super(); this.s = null;
    this.port.onmessage = (e) => { const { bed, rate, seed } = e.data; this.s = [createBedStream(bed, rate, seed), createBedStream(bed, rate, (seed ^ 0x9e3779b9) >>> 0)]; };
  }
  process(_, outs) {
    const o = outs[0]; if (!this.s) return true;
    for (let c = 0; c < o.length; c++) this.s[Math.min(c, 1)].read(o[c]);
    return true;
  }
}
registerProcessor('echo-bed', EchoBed);
