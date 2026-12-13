import { analyzeSamples } from '../lib/cat-audio.js';
import { classify, resultWording } from '../lib/cat-classify.js';
import { CatStore } from '../lib/cat-store.js';
import { humanToCat, safeSound, CAT_SOUND_LABELS } from '../lib/cat-talk.js';

const $ = (id) => document.getElementById(id);
const store = new CatStore();
let ctxSet = new Set();
let last = null;
let labels = JSON.parse(localStorage.getItem('catLabels') || '{}');

document.querySelectorAll('.chip').forEach((b) => {
  b.onclick = () => {
    const k = b.dataset.k;
    const on = b.getAttribute('aria-pressed') === 'true';
    b.setAttribute('aria-pressed', String(!on));
    if (on) ctxSet.delete(k); else ctxSet.add(k);
    if (last) render(last);
  };
});

function drawWave(data) {
  const c = $('wave'), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = '#a78bfa'; g.lineWidth = 2; g.beginPath();
  const step = Math.max(1, Math.floor(data.length / c.width));
  for (let x = 0; x < c.width; x++) {
    let m = 0;
    for (let i = 0; i < step; i++) m = Math.max(m, Math.abs(data[x * step + i] || 0));
    const y = m * c.height * 0.48;
    g.moveTo(x, c.height / 2 - y); g.lineTo(x, c.height / 2 + y);
  }
  g.stroke();
}

function render(features) {
  last = features;
  const r = classify(features, ctxSet);
  $('result').style.display = 'block';
  $('meaning').textContent = r.meaning + ' · ' + r.conf + '%';
  $('confbar').style.width = r.conf + '%';
  $('conf').textContent = features.voiced.toFixed(2) + 's of voice · ' + features.calls + ' call' + (features.calls > 1 ? 's' : '') + (features.f0Med ? ' · pitch ~' + Math.round(features.f0Med) + ' Hz' : '');
  $('why').textContent = r.why;
  $('alts').textContent = r.alts;
  $('check').textContent = r.check;
  $('labelNote').textContent = labels[r.top] ? 'Confirmed ' + labels[r.top] + '× before.' : '';
  $('labelBtn').onclick = () => {
    if (!r.top) return;
    labels[r.top] = (labels[r.top] || 0) + 1;
    localStorage.setItem('catLabels', JSON.stringify(labels));
    render(features);
  };
}

async function decodeAndRun(arrayBuffer) {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await ac.decodeAudioData(arrayBuffer);
  const data = buf.getChannelData(0);
  drawWave(data);
  const features = analyzeSamples(data, buf.sampleRate);
  render(features);
  $('status').textContent = '';
}

let recorder, chunks = [];
$('record').onclick = async () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream); chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      $('record').textContent = '● Record a meow';
      try { await decodeAndRun(await new Blob(chunks).arrayBuffer()); }
      catch (e) { $('status').innerHTML = '<span class="err">' + e.message + '</span>'; }
    };
    recorder.start();
    $('record').textContent = '■ Stop';
    $('status').textContent = 'Listening… tap Stop when the meow ends.';
  } catch (e) {
    $('status').innerHTML = '<span class="err">Microphone blocked or unavailable. Allow mic access, or upload audio / try a sample instead.</span>';
  }
};

$('upload').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try { await decodeAndRun(await f.arrayBuffer()); }
  catch (err) { $('status').innerHTML = '<span class="err">Could not read that audio file.</span>'; }
};

function sample(kind) {
  const sr = 44100, dur = kind === 'greet' ? 0.5 : 2.2, n = Math.floor(sr * dur);
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0);
  const calls = kind === 'greet' ? [[0, 0.35, 700, 520]] : [[0, 0.8, 520, 380], [1.0, 0.8, 540, 370], [1.95, 0.25, 500, 420]];
  for (const [start, len, f0, f1] of calls) {
    let phase = 0;
    for (let i = 0; i < len * sr; i++) {
      const t = i / sr, p = i / (len * sr), freq = f0 + (f1 - f0) * p;
      phase += 2 * Math.PI * freq / sr;
      const env = Math.sin(Math.PI * Math.min(1, p)) ** 1.5;
      d[Math.floor(start * sr) + i] = env * (0.7 * Math.sin(phase) + 0.25 * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase));
    }
  }
  drawWave(d);
  const features = analyzeSamples(d, sr);
  render(features);
  $('status').textContent = '';
}
$('sampleGreet').onclick = () => sample('greet');
$('sampleDemand').onclick = () => sample('demand');

function addBubble(who, text) {
  const log = $('chatLog');
  const div = document.createElement('div');
  div.style.margin = '6px 0';
  div.style.padding = '8px 12px';
  div.style.borderRadius = '12px';
  div.style.maxWidth = '80%';
  div.style.background = who === 'You' ? '#1d1d3d' : '#2a1a5e';
  div.style.alignSelf = who === 'You' ? 'flex-end' : 'flex-start';
  div.textContent = who + ': ' + text;
  log.appendChild(div);
  $('chat').style.display = 'block';
}

let conversation = false;
$('talk').onclick = () => {
  conversation = !conversation;
  $('talk').textContent = conversation ? 'Stop' : 'Talk';
  $('status').textContent = conversation ? 'Listening…' : '';
  if (conversation) {
    // start recording
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      const rec = new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        try {
          const buf = await new Blob(chunks).arrayBuffer();
          const ac = new (window.AudioContext || window.webkitAudioContext)();
          const audioBuf = await ac.decodeAudioData(buf);
          const data = audioBuf.getChannelData(0);
          const features = analyzeSamples(data, audioBuf.sampleRate);
          const r = classify(features, ctxSet);
          if (r.top) {
            addBubble('Cat', r.meaning + ' · ' + r.conf + '%');
          } else {
            addBubble('Cat', 'No clear cat sound');
          }
        } catch (e) { /* ignore */ }
        if (conversation) $('talk').click();
      };
      rec.start();
      setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 4000);
    }).catch(() => { $('status').innerHTML = '<span class="err">Microphone blocked.</span>'; conversation = false; $('talk').textContent = 'Talk'; });
  }
};

// human-to-cat: type a phrase
const input = document.createElement('input');
input.type = 'text';
input.placeholder = 'Say something to your cat…';
input.style.cssText = 'width:100%;padding:10px;border-radius:8px;border:1px solid var(--line);background:#1d1d3d;color:var(--txt);margin-top:8px';
const btn = document.createElement('button');
btn.textContent = 'Say it';
btn.style.marginTop = '8px';
btn.onclick = () => {
  const text = input.value.trim();
  if (!text) return;
  addBubble('You', text);
  const { sound } = humanToCat(text);
  const safe = safeSound(sound);
  addBubble('Cat', CAT_SOUND_LABELS[safe] || safe);
  input.value = '';
};
const chatCard = $('result').parentElement;
// append to result card area
$('result').insertAdjacentElement('afterend', input);
input.insertAdjacentElement('afterend', btn);

$('talkback').onclick = () => {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(880, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(1320, ac.currentTime + 0.18);
  g.gain.setValueAtTime(0.0001, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.4);
};
