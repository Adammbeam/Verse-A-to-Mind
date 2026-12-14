// /echo-rooms/: record a place, get a room. The take becomes a bed that does not repeat (lib/echo-room.js, lib/echo-bed-worklet.js) and the sounds that stood out, standing
// in the room: tap one to hear it again where it stands, tap the floor to walk there. Nothing leaves the device unless Share is tapped: that stores the room as one small file (lib/echo-share.js, /api/echo-share) and gives a link, /echo-rooms/?s=<id>, that opens the same room on any device.
import { capture } from '/lib/audio-capture.js';
import { segmentEvents } from '/lib/audio-segment.js';
import { buildRoom, resample, errorText, ERRORS, clipOf } from '/lib/echo-room.js';
import { makeLoop } from '/lib/echo-dsp.js';
import { lightOf } from '/lib/echo-light.js';
import { loadClassifier, groupsOf, windowScores, maxScores, labelOf, WINDOW_S } from '/lib/echo-classify.js';
import { saveRoom, listRooms, loadRoom, deleteRoom, keepForGood, isPaid, canSave } from '/lib/echo-store.js';
import { place, toPixel, fromPixel, nearest, walk } from '/lib/echo-scene.js';
import { encodeRoom, decodeRoom, ID_RE } from '/lib/echo-share.js';

const $ = (id) => document.getElementById(id);
let ctx = null, cap = null, room = null, bed = null, g = null, me = { x: 0, z: 0.4 }, pulse = 0;
const live = new Set();
const say = (s, bad) => { $('msg').textContent = s; $('msg').classList.toggle('bad', !!bad); };
const name = (o, i) => (o.label || 'Sound') + ' ' + (i + 1);

function graph() {
  if (g) return g;
  const gain = ctx.createGain(), an = ctx.createAnalyser(); an.fftSize = 1024; gain.gain.value = +$('vol').value; gain.connect(an); an.connect(ctx.destination);
  return (g = { gain, an });
}
function listen() {
  const l = ctx.listener;
  if (l.positionX) { l.positionX.value = me.x; l.positionY.value = 0; l.positionZ.value = -me.z; } else if (l.setPosition) l.setPosition(me.x, 0, -me.z);
}
function paint(now = performance.now()) {
  const c = $('stage'), k = c.getContext('2d'), W = c.width, H = c.height, L = lightOf(room ? room.hour : 12);
  const sky = k.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, L.sky); sky.addColorStop(1, L.glow); k.fillStyle = sky; k.fillRect(0, 0, W, H);
  k.fillStyle = L.lum > 0.5 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.1)'; k.fillRect(0, H * 0.55, W, H * 0.45);
  if (!room) return; let busy = false;
  room.things.forEach((o, i) => {
    const p = toPixel(o, W, H), age = (now - (o.at || -1e9)) / 900, on = age >= 0 && age < 1; busy = busy || on;
    k.beginPath(); k.arc(p.x, p.y, 16 + (on ? 14 * (1 - age) : 0), 0, 7); k.fillStyle = L.lum > 0.5 ? '#15131c' : '#ecebf5'; k.globalAlpha = on ? 0.95 : 0.7; k.fill(); k.globalAlpha = 1;
    k.fillStyle = L.lum > 0.5 ? '#15131c' : '#ecebf5'; k.font = '22px system-ui'; k.textAlign = 'center'; k.fillText(name(o, i), p.x, p.y - 26);
  });
  const m = toPixel(me, W, H); k.strokeStyle = '#a58bff'; k.lineWidth = 4; k.beginPath(); k.arc(m.x, m.y, 12, 0, 7); k.stroke();
  if (busy) requestAnimationFrame(paint);
}
function things() {
  const ul = $('things'); ul.textContent = '';
  room.things.forEach((o, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = name(o, i) + ' · ' + o.t0.toFixed(1) + ' s'; b.addEventListener('click', () => hear(i)); li.append(b); ul.append(li); });
}
async function hear(i) {
  const o = room.things[i]; ctx = ctx || new AudioContext(); await ctx.resume(); const { gain } = graph(); listen();
  const x = resample(o.clip, room.rate, ctx.sampleRate), b = ctx.createBuffer(1, x.length, ctx.sampleRate); b.copyToChannel(x, 0);
  const s = ctx.createBufferSource(), p = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, positionX: o.x, positionY: 0, positionZ: -o.z });
  s.buffer = b; s.connect(p); p.connect(gain); live.add(s); s.onended = () => live.delete(s); s.start(); o.at = performance.now(); paint(o.at); say(name(o, i) + ' at ' + o.x.toFixed(1) + ' m, ' + o.z.toFixed(1) + ' m away.');
}
async function start() {
  if (!room) return;
  ctx = ctx || new AudioContext(); await ctx.resume(); stop(true); const { gain } = graph(); listen();
  const samples = resample(room.bed, room.rate, ctx.sampleRate); let node;
  try {
    if (!ctx.audioWorklet) throw new Error('no worklet');
    if (!start.ready) { await ctx.audioWorklet.addModule('/lib/echo-bed-worklet.js'); start.ready = true; }
    node = new AudioWorkletNode(ctx, 'echo-bed', { outputChannelCount: [2] }); node.port.postMessage({ bed: samples, rate: ctx.sampleRate, seed: room.seed }); node.connect(gain);
  } catch (_) {
    try { const l = makeLoop(samples, ctx.sampleRate).loop, b = ctx.createBuffer(1, l.length, ctx.sampleRate); b.copyToChannel(l, 0); node = ctx.createBufferSource(); node.buffer = b; node.loop = true; node.connect(gain); node.start(); }
    catch (e) { say('Sound could not start.', true); return; }
  }
  bed = node; say('Playing the room.');
}
function stop(quiet) {
  const had = bed || live.size; for (const s of live) { try { s.stop(); } catch (_) {} } live.clear();
  if (bed) { try { bed.disconnect(); if (bed.stop) bed.stop(); } catch (_) {} bed = null; }
  if (had && !quiet) say('Stopped.');
}
const level = () => { if (!g) return 0; const d = new Float32Array(g.an.fftSize); g.an.getFloatTimeDomainData(d); let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); return p; };
async function shelf() {
  let rooms = []; try { rooms = await listRooms(); } catch (_) { return say('Saved rooms could not be read.', true); }
  $('mine').hidden = !rooms.length; const ul = $('saved'); ul.textContent = '';
  for (const r of rooms) {
    const li = document.createElement('li'), o = document.createElement('button'), d = document.createElement('button'); o.type = d.type = 'button';
    o.textContent = 'Open · ' + new Date(r.saved).toLocaleDateString() + ' · ' + r.seconds.toFixed(0) + ' s · ' + r.count + ' sounds' + (r.names.length ? ' (' + [...new Set(r.names)].join(', ') + ')' : ''); d.textContent = 'Delete';
    o.addEventListener('click', async () => { try { enter(await loadRoom(r.id)); await start(); } catch (_) { say('That room could not be opened.', true); } });
    d.addEventListener('click', async () => { try { await deleteRoom(r.id); await shelf(); say('Deleted.'); } catch (_) { say('Could not delete.', true); } }); li.append(o, d); ul.append(li);
  }
}
function enter(r) { stop(true); room = r; $('unshare').hidden = !(r.shared && r.shared.key); me = { x: 0, z: 0.4 }; $('room').hidden = false; things(); paint(); }
async function save() {
  if (!room) return; let n = 0; try { n = (await listRooms()).length; } catch (_) { return say('Could not save: this browser blocks storage.', true); }
  if (!canSave(n, await isPaid())) return say('The free plan keeps 1 room. Delete it, or get MultiVerse to keep more.', true);
  try { await saveRoom(room); const kept = await keepForGood(); say(kept ? 'Saved.' : 'Saved. This browser may clear it if it runs low on space.'); await shelf(); } catch (_) { say('Could not save: this browser blocks storage.', true); }
}
// Share: the room becomes a short link (the phone's share sheet when there is one, else the link is copied). A room opened from a link keeps its link, so sharing it again hands on the same one.
const apiUrl = (q) => { const u = new URL('/api/echo-share', location.origin); u.search = new URLSearchParams(q); return u; };
async function share() {
  if (!room) return;
  try {
    if (!room.shared) {
      const f = encodeRoom(room); if (!f) return say('This room is too long to share.', true);
      $('share').disabled = true; say('Making the link…');
      const r = await fetch('/api/echo-share', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: f });
      if (r.status === 429) return say('Too many links today. Try again tomorrow.', true);
      if (!r.ok) return say('The link could not be made. Try again in a moment.', true);
      const j = await r.json(); room.shared = { id: j.id, key: j.key };
    }
    const url = location.origin + '/echo-rooms/?s=' + room.shared.id; $('unshare').hidden = !room.shared.key;
    if (navigator.share) { try { await navigator.share({ title: 'An Echo Room', url }); say('Shared. ' + url); return; } catch (e) { if (e && e.name === 'AbortError') return say('Link ready: ' + url); } }
    try { await navigator.clipboard.writeText(url); say('Link copied: ' + url); } catch (_) { say('Link: ' + url); }
  } catch (_) { say('The link could not be made. Check the connection.', true); } finally { $('share').disabled = false; }
}
async function unshare() {
  if (!room || !room.shared || !room.shared.key) return;
  try { const r = await fetch(apiUrl({ id: room.shared.id, key: room.shared.key }), { method: 'DELETE' }); if (!r.ok && r.status !== 404) throw new Error('x'); room.shared = null; $('unshare').hidden = true; say('Stopped. That link no longer opens the room.'); }
  catch (_) { say('Could not stop sharing. Try again.', true); }
}
// a link: /echo-rooms/?s=<id> brings the shared room in; a tap on Enter plays it (a phone allows sound only after a tap)
async function fromLink(id) {
  say('Opening the shared room…');
  try {
    const r = await fetch(apiUrl({ id })); if (!r.ok) return say('That room is not there any more.', true);
    const got = decodeRoom(new Uint8Array(await r.arrayBuffer())); if (!got) return say('That room could not be opened.', true);
    got.shared = { id }; enter(got); say('Tap Enter to hear the room.'); $('enter').focus();
  } catch (_) { say('That room could not be opened. Check the connection.', true); }
}
$('share').addEventListener('click', share); $('unshare').addEventListener('click', unshare);
{ const sid = new URLSearchParams(location.search).get('s'); if (sid && ID_RE.test(sid)) fromLink(sid); }
function go(p) { me = p; if (ctx) listen(); paint(); }

async function record() {
  ctx = ctx || new AudioContext(); await ctx.resume(); stop(true); say('');
  $('rec').disabled = true; $('stopRec').disabled = false;
  try {
    cap = await capture(ctx, { seconds: +$('len').value, onLevel: (v) => { $('lvl').style.width = Math.min(100, v * 400) + '%'; } });
    say('Recording…'); const take = await cap.done; cap = null; $('lvl').style.width = '0';
    say('Listening to the take…'); await new Promise((r) => setTimeout(r, 30));
    let clf = null, G = null, voice = [], note = '';
    try { [clf, G] = await Promise.all([loadClassifier(), groupsOf()]); const w = windowScores(clf, take.samples, take.rate); w.forEach((s, i) => { if (labelOf(s, G).voice) voice.push([i * WINDOW_S, (i + 1) * WINDOW_S]); });
    const own = segmentEvents(take.samples, take.rate).filter((e) => !labelOf(maxScores(windowScores(clf, clipOf(take.samples, take.rate, e), take.rate)), G).voice); // a sound that is not voice as a whole keeps its windows
    voice = voice.filter((v) => !own.some((e) => e.t0 < v[1] && e.t1 > v[0])); } catch (_) { clf = null; note = ERRORS.names; }
    const d = new Date(), r = buildRoom(take.samples, take.rate, d.getHours() + d.getMinutes() / 60, voice);
    if (clf) for (const o of r.objects) o.label = labelOf(maxScores(windowScores(clf, o.clip, take.rate)), G).label;
    const spots = place(r.seed, r.objects.length);
    room = { ...r, things: r.objects.map((o, i) => ({ ...o, ...spots[i] })) }; me = { x: 0, z: 0.4 };
    $('room').hidden = false; things(); paint(); await start(); if (r.voices) note = ERRORS.voices; if (note) say(note, true);
  } catch (e) { cap = null; say(errorText(e), true); }
  $('rec').disabled = false; $('stopRec').disabled = true; $('lvl').style.width = '0';
}
$('save').addEventListener('click', save); shelf();
$('rec').addEventListener('click', record);
$('stopRec').addEventListener('click', () => { if (cap) cap.stop(); });
$('enter').addEventListener('click', start);
$('halt').addEventListener('click', () => stop());
$('vol').addEventListener('input', () => { if (g) g.gain.gain.value = +$('vol').value; });
$('stage').addEventListener('pointerdown', (e) => {
  if (!room) return; const c = $('stage'), b = c.getBoundingClientRect(), px = (e.clientX - b.left) * c.width / b.width, py = (e.clientY - b.top) * c.height / b.height, i = nearest(room.things, px, py, c.width, c.height);
  if (i >= 0) hear(i); else go(fromPixel(px, py, c.width, c.height));
});
$('stage').addEventListener('keydown', (e) => { const d = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, 0.3], ArrowDown: [0, -0.3] }[e.key]; if (d && room) { e.preventDefault(); go(walk(me, d[0], d[1])); } });
window.__echo = { get room() { return room && { seconds: room.seconds, seed: room.seed, voice: room.voice.length, spans: room.voice.map((v) => v[0].toFixed(1) + "-" + v[1].toFixed(1)), voices: room.voices, things: room.things.map((o) => ({ t0: o.t0, x: o.x, z: o.z, label: o.label || null })) }; }, get playing() { return !!bed; }, get me() { return me; }, level, hear, walk: go };
