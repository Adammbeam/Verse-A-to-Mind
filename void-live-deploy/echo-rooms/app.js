// /echo-rooms/: record a place, get a room. The take is turned into a bed that does not repeat (lib/echo-room.js, lib/echo-bed-worklet.js); nothing leaves the device here.
import { capture } from '/lib/audio-capture.js';
import { buildRoom, resample, errorText } from '/lib/echo-room.js';
import { makeLoop } from '/lib/echo-dsp.js';
import { lightOf } from '/lib/echo-light.js';

const $ = (id) => document.getElementById(id);
let ctx = null, cap = null, room = null, play = null;
const say = (s, bad) => { $('msg').textContent = s; $('msg').classList.toggle('bad', !!bad); };

function paint() {
  const c = $('stage'), g = c.getContext('2d'), L = lightOf(room ? room.hour : 12);
  const sky = g.createLinearGradient(0, 0, 0, c.height); sky.addColorStop(0, L.sky); sky.addColorStop(1, L.glow); g.fillStyle = sky; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = L.lum > 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.10)'; g.fillRect(0, c.height * 0.72, c.width, c.height * 0.28);
}
async function start() {
  if (!room) return;
  ctx = ctx || new AudioContext(); await ctx.resume(); stop();
  const gain = ctx.createGain(); gain.gain.value = +$('vol').value; const an = ctx.createAnalyser(); an.fftSize = 1024; gain.connect(an); an.connect(ctx.destination);
  const bed = resample(room.bed, room.rate, ctx.sampleRate); let node;
  try {
    if (!ctx.audioWorklet) throw new Error('no worklet');
    if (!start.ready) { await ctx.audioWorklet.addModule('/lib/echo-bed-worklet.js'); start.ready = true; }
    node = new AudioWorkletNode(ctx, 'echo-bed', { outputChannelCount: [2] }); node.port.postMessage({ bed, rate: ctx.sampleRate, seed: room.seed }); node.connect(gain);
  } catch (_) {
    try { const l = makeLoop(bed, ctx.sampleRate).loop, b = ctx.createBuffer(1, l.length, ctx.sampleRate); b.copyToChannel(l, 0); node = ctx.createBufferSource(); node.buffer = b; node.loop = true; node.connect(gain); node.start(); }
    catch (e) { say('Sound could not start.', true); return; }
  }
  play = { node, gain, an }; say('Playing the room.');
}
function stop() { if (play) { try { play.node.disconnect(); if (play.node.stop) play.node.stop(); } catch (_) {} play = null; say('Stopped.'); } }
function level() { if (!play) return 0; const d = new Float32Array(play.an.fftSize); play.an.getFloatTimeDomainData(d); let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); return p; }

async function record() {
  ctx = ctx || new AudioContext(); await ctx.resume(); stop(); say('');
  $('rec').disabled = true; $('stopRec').disabled = false;
  try {
    const secs = +$('len').value; cap = await capture(ctx, { seconds: secs, onLevel: (v) => { $('lvl').style.width = Math.min(100, v * 400) + '%'; } });
    say('Recording…'); const take = await cap.done; cap = null; $('lvl').style.width = '0';
    say('Building the room…'); await new Promise((r) => setTimeout(r, 30));
    const d = new Date(); room = buildRoom(take.samples, take.rate, d.getHours() + d.getMinutes() / 60);
    $('room').hidden = false; paint(); await start();
  } catch (e) { cap = null; say(errorText(e), true); }
  $('rec').disabled = false; $('stopRec').disabled = true; $('lvl').style.width = '0';
}
$('rec').addEventListener('click', record);
$('stopRec').addEventListener('click', () => { if (cap) cap.stop(); });
$('enter').addEventListener('click', start);
$('halt').addEventListener('click', stop);
$('vol').addEventListener('input', () => { if (play) play.gain.gain.value = +$('vol').value; });
window.__echo = { get room() { return room && { seconds: room.seconds, seed: room.seed, objects: room.objects.length }; }, get playing() { return !!play; }, level };
