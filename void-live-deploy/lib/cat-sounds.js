// cat-sounds.js — plays cat-talk steps with the Web Audio API. Browser only. Volume is capped at 0.3.
// meow/trill/chirp/mrrp: a pulse train source (a voice-like harmonic spectrum) through two sweeping formant filters, glided from a to b Hz.
// purr: a 26 Hz pulse train of low noise bursts. Returns the total duration in seconds.
export const MAX_GAIN = 0.3;

function voice(ac, out, t0, d, a, b, kind) {
  const src = ac.createOscillator(); src.type = 'sawtooth';
  src.frequency.setValueAtTime(a, t0); src.frequency.linearRampToValueAtTime(b, t0 + d);
  if (kind === 'trill') { const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 24; lg.gain.value = a * 0.08; lfo.connect(lg).connect(src.frequency); lfo.start(t0); lfo.stop(t0 + d); }
  const f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain();
  f1.type = f2.type = 'bandpass'; f1.Q.value = f2.Q.value = 4;
  f1.frequency.setValueAtTime(kind === 'meow' ? 700 : 900, t0); f1.frequency.linearRampToValueAtTime(kind === 'meow' ? 1500 : 1200, t0 + d * 0.7);
  f2.frequency.setValueAtTime(2200, t0); f2.frequency.linearRampToValueAtTime(2800, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(MAX_GAIN, t0 + Math.min(0.06, d / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  src.connect(f1).connect(g); src.connect(f2).connect(g); g.connect(out); src.start(t0); src.stop(t0 + d + 0.02);
}

function purr(ac, out, t0, d) {
  const len = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, len, ac.sampleRate), x = buf.getChannelData(0);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < len; i++) { const ph = ((i / ac.sampleRate) * 26) % 1; x[i] = rnd() * Math.exp(-ph * 9) * 2; }
  const s = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf; lp.type = 'lowpass'; lp.frequency.value = 500; g.gain.value = MAX_GAIN;
  s.connect(lp).connect(g).connect(out); s.start(t0);
}

export function playSteps(ac, steps, destination = ac.destination) {
  let t = ac.currentTime + 0.05;
  for (const s of steps) {
    if (s.k === 'purr') purr(ac, destination, t, s.d); else voice(ac, destination, t, s.d, s.a, s.b, s.k);
    t += s.d + 0.12;
  }
  return t - ac.currentTime;
}
