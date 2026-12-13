// lib/echo-bed.js: the bed that does not repeat. Long overlap-add grains cut from the clean bed (lib/echo-dsp.js buildBed), each next grain chosen from 24 seeded
// candidates where its first 0.2 s best matches the end of the current grain, never within one longest grain of the last 4 grains, level within 3 dB.
// Same seed, same bed: the only randomness is the seeded generator. Pure, so the page's AudioWorklet (lib/echo-bed-worklet.js) and the node tests run this same code.
import { mulberry32, nccAB, rmsDb, xfade } from './echo-dsp.js';

export const BED = Object.freeze({ grainMinS: 0.6, grainMaxS: 1.4, overlapS: 0.2, candidates: 24, recent: 4, levelDb: 3 });

/** a stream of bed samples: read(out) fills the Float32Array with the next out.length samples. bed must be at least 3 s long. */
export function createBedStream(bed, rate, seed, P = BED) {
  const len = bed.length, O = Math.round(P.overlapS * rate);
  const gMax = Math.min(Math.round(P.grainMaxS * rate), Math.floor((len - O) / 2)), gMin = Math.min(Math.round(P.grainMinS * rate), gMax);
  const r = mulberry32(seed >>> 0), gLen = () => gMin + Math.floor(r() * (gMax - gMin + 1));
  let g = gLen(), s = Math.floor(r() * (len - g - O + 1));
  const recent = [s]; let pending = bed.slice(s, s + g), off = 0;
  function nextGrain() {
    const g2 = gLen(), range = len - g2 - O + 1, tail = bed.subarray(s + g, s + g + O), tailDb = rmsDb(tail);
    let bestAll = null, bestOk = null;
    for (let c = 0; c < P.candidates; c++) {
      const s2 = Math.floor(r() * range), v = nccAB(tail, 0, bed, s2, O, 2);
      if (!bestAll || v > bestAll.v) bestAll = { s2, v };
      const far = recent.every((rs) => Math.abs(s2 - rs) >= gMax), lvl = Math.abs(rmsDb(bed, s2, O) - tailDb) <= P.levelDb;
      if (far && lvl && (!bestOk || v > bestOk.v)) bestOk = { s2, v };
    }
    const pick = bestOk || bestAll, s2 = pick.s2;
    const out = new Float32Array(g2); out.set(xfade(tail, bed.subarray(s2, s2 + O), O)); out.set(bed.subarray(s2 + O, s2 + g2), O);
    recent.push(s2); if (recent.length > P.recent) recent.shift(); s = s2; g = g2;
    return out;
  }
  return {
    read(out) {
      let w = 0;
      while (w < out.length) {
        if (off >= pending.length) { pending = nextGrain(); off = 0; }
        const n = Math.min(out.length - w, pending.length - off); out.set(pending.subarray(off, off + n), w); off += n; w += n;
      }
      return out;
    },
  };
}
/** seconds of bed as one Float32Array (the same samples the worklet plays for the same bed, rate and seed) */
export function renderBed(bed, rate, seed, seconds, P = BED) { return createBedStream(bed, rate, seed, P).read(new Float32Array(Math.round(seconds * rate))); }
/** left and right: two beds from the same recording with different seeds, so the room has width without any fake reverb */
export function renderBedStereo(bed, rate, seed, seconds, P = BED) { return [renderBed(bed, rate, seed, seconds, P), renderBed(bed, rate, (seed ^ 0x9e3779b9) >>> 0, seconds, P)]; }
