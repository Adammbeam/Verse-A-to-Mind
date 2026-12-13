// lib/audio-capture.js: record raw sound from the microphone as numbers. The processing the phone would add (echo cancelling, noise suppression, auto gain) is switched off,
// then the settings the browser really gave are returned, so a room remembers the place, not a cleaned-up copy. Used by /echo-rooms/.
// Failures are named, never silent: CaptureError.code is 'unsupported' | 'blocked' | 'nomic' | 'failed'.
export class CaptureError extends Error { constructor(code) { super(code); this.code = code; } }

const WORKLET = 'class R extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}process(i){const c=i[0]&&i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice());this.n=0}}return true}}registerProcessor("echo-rec",R)';

export function captureError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return new CaptureError('blocked');
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'NotReadableError') return new CaptureError('nomic');
  return e instanceof CaptureError ? e : new CaptureError('failed');
}
/** ctx: an AudioContext made in a tap. -> { stop(), done: Promise<{ samples: Float32Array, rate, settings }> }; onLevel(rms 0..1) about 20 times a second; stops by itself after seconds */
export async function capture(ctx, { seconds = 10, onLevel } = {}) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') throw new CaptureError('unsupported');
  let stream, node;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    node = new AudioWorkletNode(ctx, 'echo-rec', { numberOfOutputs: 0 });
  } catch (e) { if (stream) stream.getTracks().forEach((t) => t.stop()); throw captureError(e); }
  const src = ctx.createMediaStreamSource(stream), parts = []; let frames = 0, finish, timer = null, ended = false;
  const done = new Promise((res) => { finish = res; });
  const end = () => {
    if (ended) return; ended = true; clearTimeout(timer); src.disconnect(); node.disconnect(); stream.getTracks().forEach((t) => t.stop());
    const samples = new Float32Array(frames); let o = 0; for (const p of parts) { samples.set(p, o); o += p.length; }
    finish({ samples, rate: ctx.sampleRate, settings: stream.getAudioTracks()[0] ? stream.getAudioTracks()[0].getSettings() : {} });
  };
  node.port.onmessage = (e) => {
    parts.push(e.data); frames += e.data.length;
    if (onLevel) { let s = 0; for (const v of e.data) s += v * v; onLevel(Math.sqrt(s / e.data.length)); }
    if (frames >= seconds * ctx.sampleRate) end();
  };
  src.connect(node); timer = setTimeout(end, (seconds + 1) * 1000);
  return { stop: end, done };
}
