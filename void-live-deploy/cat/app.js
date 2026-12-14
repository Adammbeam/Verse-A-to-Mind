// Cat Translator page. Real audio only: Record, Upload, Sample and hands-free Talk all run the same analyzer + classifier.
import { analyzeSamples } from '../lib/cat-audio.js';
import { classify, MEANING_LABELS } from '../lib/cat-classify.js';
import { Segmenter } from '../lib/cat-vad.js';
import { CatStore } from '../lib/cat-store.js';
import { humanToCat } from '../lib/cat-talk.js';
import { playSteps } from '../lib/cat-sounds.js';

const $ = (id) => document.getElementById(id);
const store = new CatStore();
const ctxSet = new Set();
const AC = window.AudioContext || window.webkitAudioContext;
let audio = null, last = null, lastSlope = 0;
const getAC = () => { if (!audio) audio = new AC(); if (audio.state === 'suspended') audio.resume(); return audio; };
const status = (t, err) => { const s = $('status'); s.textContent = t || ''; s.className = 'small' + (err ? ' err' : ''); };

// ---- the cat (per-cat learning) ----
const catId = () => (($('catName').value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-cat');
$('catName').value = localStorage.getItem('catName') || '';
$('catName').onchange = () => localStorage.setItem('catName', $('catName').value.trim());
const loadCat = async () => (await store.getCat(catId())) || { id: catId(), name: $('catName').value.trim() || 'My cat', labels: [], updated: 0 };

document.querySelectorAll('.chip').forEach((b) => {
  b.onclick = async () => {
    const k = b.dataset.k, on = b.getAttribute('aria-pressed') === 'true';
    b.setAttribute('aria-pressed', String(!on));
    if (on) ctxSet.delete(k); else ctxSet.add(k);
    if (last) await show(last);
  };
});

function drawWave(data) {
  const c = $('wave'), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height); g.strokeStyle = '#a78bfa'; g.lineWidth = 2; g.beginPath();
  const step = Math.max(1, Math.floor(data.length / c.width));
  for (let x = 0; x < c.width; x++) {
    let m = 0; for (let i = 0; i < step; i++) m = Math.max(m, Math.abs(data[x * step + i] || 0));
    g.moveTo(x, c.height / 2 - m * c.height * 0.48); g.lineTo(x, c.height / 2 + m * c.height * 0.48);
  }
  g.stroke();
}

// ---- result card ----
async function show(features) {
  last = features;
  const r = classify(features, ctxSet, await loadCat());
  last.result = r;
  $('result').style.display = 'block';
  $('meaning').textContent = r.top ? r.meaning + ' · ' + r.conf + '%' : 'No clear cat sound';
  $('confbar').style.width = r.top ? r.conf + '%' : '0%';
  $('conf').textContent = features.voiced.toFixed(1) + ' s of sound · ' + features.calls + ' call' + (features.calls === 1 ? '' : 's') + (features.f0Med ? ' · pitch ~' + Math.round(features.f0Med) + ' Hz' : '');
  $('why').textContent = r.top ? r.why : '';
  $('alts').textContent = r.alts || ''; $('altsRow').classList.toggle('hide', !r.alts);
  $('check').textContent = r.top ? r.check : ''; $('checkRow').classList.toggle('hide', !r.top);
  for (const id of ['right', 'wrong']) $(id).classList.toggle('hide', !r.top);
  $('pick').classList.add('hide'); $('labelNote').textContent = '';
  return r;
}

async function labelIt(label) {
  if (!last) return;
  const cat = await loadCat();
  cat.labels.push({ label, features: last, t: Date.now() }); cat.labels = cat.labels.slice(-60); cat.updated = Date.now();
  const f = cat.labels[cat.labels.length - 1].features; delete f.result;
  await store.putCat(cat);
  $('pick').classList.add('hide'); $('labelNote').textContent = 'Saved for ' + cat.name + ': ' + MEANING_LABELS[label] + '.';
  $('result').dataset.labelled = label;
}
$('right').onclick = () => last && last.result && last.result.top && labelIt(last.result.top);
$('wrong').onclick = () => {
  const p = $('pick'); p.innerHTML = '';
  for (const k of ['demand', 'distress', 'purr', 'hiss']) { const b = document.createElement('button'); b.textContent = MEANING_LABELS[k]; b.onclick = () => labelIt(k); p.appendChild(b); }
  p.classList.remove('hide');
};

// ---- one clip: Record / Upload / Sample ----
async function runBuffer(arrayBuffer) {
  const buf = await getAC().decodeAudioData(arrayBuffer);
  const data = buf.getChannelData(0); drawWave(data);
  let features;
  try { features = analyzeSamples(data, buf.sampleRate); }
  catch (e) { if (/too quiet/.test(String(e && e.message))) { status("Didn't hear a cat. Try again closer."); return; } throw e; }
  await show(features); status('');
}
let recorder = null, rchunks = [];
$('record').onclick = async () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream); rchunks = [];
    recorder.ondataavailable = (e) => rchunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); $('record').textContent = '● Record'; $('record').classList.remove('on');
      try { await runBuffer(await new Blob(rchunks).arrayBuffer()); } catch (e) { status('Could not read that recording.', true); }
    };
    recorder.start(); $('record').textContent = '■ Stop'; $('record').classList.add('on'); status('Listening');
    setTimeout(() => { if (recorder && recorder.state === 'recording') recorder.stop(); }, 15000);
  } catch (e) { status('Mic blocked.', true); }
};
$('upload').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { await runBuffer(await f.arrayBuffer()); } catch (err) { status('Could not read that audio file.', true); }
  e.target.value = '';
};
for (const [id, file] of [['sampleFood', 'food'], ['samplePurr', 'purr'], ['sampleHiss', 'hiss']]) {
  $(id).onclick = async () => {
    try { const res = await fetch('/cat/samples/' + file + '.mp3'); if (!res.ok) throw new Error('HTTP ' + res.status); await runBuffer(await res.arrayBuffer()); } catch (err) { status('Could not load the sample.', true); } // void-review: ok (a click handler, not a database loop)
  };
}

// ---- chat ----
function bubble(who, text) {
  const d = document.createElement('div'); d.className = 'b ' + (who === 'You' ? 'you' : 'cat');
  const s = document.createElement('small'); s.textContent = who; d.appendChild(s); d.appendChild(document.createTextNode(text));
  const log = $('chatLog'); log.appendChild(d); log.scrollTop = log.scrollHeight;
}

// echo guard: nothing the page plays is ever heard back as the cat or the human
let mutedUntil = 0;
function speakCat(text, slope) {
  const o = humanToCat(text, slope), ac = getAC();
  const dur = playSteps(ac, o.steps);
  mutedUntil = performance.now() + dur * 1000 + 500;
  return o;
}
async function sayIt(text) {
  text = String(text || '').trim(); if (!text) return;
  bubble('You', text);
  const o = speakCat(text, lastSlope);
  bubble('Cat', o.line.split('→ ')[1] || o.line);
}
$('say').onclick = () => { sayIt($('sayText').value); $('sayText').value = ''; };
$('sayText').onkeydown = (e) => { if (e.key === 'Enter') $('say').click(); };
$('talkback').onclick = () => { const r = last && last.result && last.result.top; const o = speakCat(r === 'hiss' ? 'stop' : r === 'distress' ? 'good' : r === 'demand' ? 'food' : 'hello', 0); status('Played: ' + (o.line.split('→ ')[1] || '')); };

// ---- Talk: hands-free two-way ----
let talk = null;
async function startTalk() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { status('Mic blocked.', true); return; }
  const ac = getAC(), src = ac.createMediaStreamSource(stream), node = ac.createScriptProcessor(2048, 1, 1), mute = ac.createGain();
  mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(ac.destination);
  const seg = new Segmenter(ac.sampleRate), queue = []; let busy = false;
  const pump = async () => {
    if (busy) return; busy = true;
    while (queue.length) {
      const s = queue.shift();
      if (performance.now() < mutedUntil) continue;
      let f; try { f = analyzeSamples(s.data, ac.sampleRate); } catch (e) { continue; } // a too-quiet stretch is skipped, and the pump keeps listening
      if (f.slopeStPerSec) lastSlope = f.slopeStPerSec;
      const r = classify(f, ctxSet, await loadCat());
      if (r.top) { last = f; last.result = r; drawWave(s.data); await show(f); bubble('Cat', r.meaning + ' · ' + r.conf + '%'); }
      resetIdle();
    }
    busy = false;
  };
  node.onaudioprocess = (e) => {
    if (performance.now() < mutedUntil) return;
    for (const s of seg.push(new Float32Array(e.inputBuffer.getChannelData(0)))) queue.push(s);
    if (queue.length) pump();
  };
  // your voice, to the cat
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
  if (SR) {
    rec = new SR(); rec.continuous = true; rec.interimResults = false; rec.lang = navigator.language || 'en-US';
    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (!ev.results[i].isFinal) continue;
        const text = ev.results[i][0].transcript.trim();
        if (text && performance.now() >= mutedUntil) { sayIt(text); resetIdle(); }
      }
    };
    rec.onend = () => { if (talk && talk.rec === rec) { try { rec.start(); } catch (e) { console.debug('recognition already running'); } } }; // void-review: ok
    try { rec.start(); } catch (e) { rec = null; }
  }
  let idle = null; const resetIdle = () => { clearTimeout(idle); idle = setTimeout(stopTalk, 10 * 60 * 1000); };
  const onVis = () => { if (document.hidden) stopTalk(); };
  document.addEventListener('visibilitychange', onVis); resetIdle();
  talk = { stream, node, src, mute, rec, idle: () => clearTimeout(idle), onVis };
  $('talk').textContent = '■ Stop'; $('talk').classList.add('on');
  status(SR ? 'Listening both ways' : 'Listening to the cat. Type to answer.');
}
function stopTalk() {
  if (!talk) return; const t = talk; talk = null;
  t.idle(); document.removeEventListener('visibilitychange', t.onVis);
  if (t.rec) { t.rec.onend = null; try { t.rec.stop(); } catch (e) { console.debug('recognition already stopped'); } } // void-review: ok
  t.node.onaudioprocess = null; try { t.src.disconnect(); t.node.disconnect(); t.mute.disconnect(); } catch (e) { console.debug('audio nodes already gone'); } // void-review: ok
  t.stream.getTracks().forEach((x) => x.stop());
  $('talk').textContent = 'Talk'; $('talk').classList.remove('on'); status('');
}
$('talk').onclick = () => (talk ? stopTalk() : startTalk());
window.__cat = { get talking() { return !!talk; } };
