// Starcode page: Word (1/2/4 boards, hard mode), Trickster, Code, Digits and Lantern on one engine (/lib/starcode/engine.js), one stats sheet and one coach.
import { createWord, createCode, createLantern, shareText, hashStr, dayKey } from '/lib/starcode/engine.js';
import { saveOf, loadOf } from '/lib/game-kit.js';
const $ = (id) => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ST = localStorage, PK = 'a2m.starcode.prefs.v1', SK = 'a2m.starcode.stats.v1', SOUND = 'a2m.void.arcade.sound.v1';
const MODES = [
  { id: 'word', name: 'Word', line: 'Five letters, six tries. Green is right, gold is elsewhere.' },
  { id: 'twin', name: 'Twin', line: 'Two words at once. Every guess counts on both. Seven tries.', boards: 2 },
  { id: 'quad', name: 'Quad', line: 'Four words at once. Nine tries.', boards: 4 },
  { id: 'trick', name: 'Trickster', line: 'The word is never fixed: it dodges to keep the most words possible. Fewest guesses wins.', trick: true },
  { id: 'code', name: 'Code', line: 'Crack four star colours in ten tries. Dots tell you how close.', kind: 'colors' },
  { id: 'digits', name: 'Digits', line: 'Crack four different digits. Right place or just in the code.', kind: 'digits' },
  { id: 'lantern', name: 'Lantern', line: 'Name letters to light a hidden word. Seven lanterns, each wrong letter dims one.' },
];
const SYMS = ['●', '▲', '■', '◆', '★', '✚'], COLS = ['#ff6b8b', '#ffb454', '#ffe36b', '#6be6a2', '#6bb7ff', '#b48bff'];
let prefs = { hard: false, hc: false, mode: 'word', daily: false }, stats = { modes: {}, days: [] }, W = null, cur = null, codeCur = [], lastShown = 0, sure = 0;
try { Object.assign(prefs, JSON.parse(ST.getItem(PK) || '{}')); stats = Object.assign(stats, JSON.parse(ST.getItem(SK) || '{}')); } catch (_) { /* fresh */ }
const savePrefs = () => { try { ST.setItem(PK, JSON.stringify(prefs)); ST.setItem(SK, JSON.stringify(stats)); } catch (_) { /* full */ } };
let audio = null; const beep = (f, d = 0.06) => { try { if (ST.getItem(SOUND) !== '1') return; audio ||= new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), v = audio.createGain(); o.frequency.value = f; v.gain.value = 0.04; o.connect(v); v.connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch (_) { /* silent */ } };
const modeOf = (id) => MODES.find((m) => m.id === id) || MODES[0], isWord = (m) => ['word', 'twin', 'quad', 'trick'].includes(m.id);
const keyOf = (m, daily) => 'starcode-' + m.id + (daily ? '-' + dayKey() : ''), seedFor = (m, daily) => (daily ? hashStr(m.id + ':' + dayKey()) : (Math.random() * 4294967296) >>> 0);

function make(m, daily) {
  const seed = seedFor(m, daily);
  if (isWord(m)) return createWord({ answers: W.ANSWERS, guesses: W.GUESSES, seed, boards: m.boards || 1, trick: !!m.trick, hard: prefs.hard });
  if (m.kind) return createCode({ kind: m.kind, seed });
  return createLantern({ words: W.HANG, seed });
}
function open(id, daily) {
  const m = modeOf(id); prefs.mode = m.id; prefs.daily = !!daily; codeCur = []; lastShown = 0;
  const g = make(m, daily), wrap = { m, daily: !!daily, g, coached: 0, counted: false, day: dayKey() };
  const old = loadOf(ST, keyOf(m, daily), 1);
  if (old && old.save) { try { g.load(old.save); wrap.coached = old.coached || 0; wrap.counted = !!old.counted; lastShown = g.state.rows ? g.state.rows.length : 0; } catch (_) { /* start fresh */ } }
  cur = wrap; $('live').textContent = ''; draw(); savePrefs(); persist();
}
function persist() { if (cur) saveOf(ST, keyOf(cur.m, cur.daily), { save: cur.g.save(), coached: cur.coached, counted: cur.counted }, 1); }
function fresh() { const m = cur.m, g = make(m, false); try { ST.removeItem('a2m.void.studio.' + keyOf(m, false) + '.v1'); } catch (_) { /* none */ } cur = { m, daily: false, g, coached: 0, counted: false, day: dayKey() }; prefs.daily = false; codeCur = []; lastShown = 0; $('live').textContent = ''; draw(); persist(); }

function record() {
  const s = cur.g.state; if (cur.counted || s.phase === 'play') return; cur.counted = true;
  const b = (stats.modes[cur.m.id] ||= { played: 0, won: 0, streak: 0, maxStreak: 0, best: null, dist: {} });
  b.played++; if (s.won) { b.won++; b.streak++; b.maxStreak = Math.max(b.maxStreak, b.streak); const sc = s.mode === 'lantern' ? s.misses.length : s.score; b.dist[sc] = (b.dist[sc] || 0) + 1; b.best = b.best == null ? sc : Math.min(b.best, sc); } else b.streak = 0;
  if (cur.daily && !stats.days.includes(dayKey())) stats.days.push(dayKey());
  beep(s.won ? 880 : 200, 0.2); if (s.won) setTimeout(celebrate, 450); savePrefs();
}
const dailyStreak = () => { let n = 0; const d = new Date(); for (;;) { const k = dayKey(d); if (stats.days.includes(k)) { n++; d.setDate(d.getDate() - 1); } else if (n === 0 && k === dayKey()) d.setDate(d.getDate() - 1); else break; } return n; };

// ---------- drawing ----------
function draw() {
  const s = cur.g.state, m = cur.m; document.body.classList.toggle('hc', prefs.hc);
  $('mode').textContent = m.name; $('sub').textContent = (cur.daily ? 'Daily ' + cur.day : 'Free play') + (s.hard ? ' · hard' : ''); $('daily').setAttribute('aria-pressed', String(cur.daily));
  $('msg').textContent = s.msg || (s.phase === 'play' ? m.line : '');
  const B = $('boards'); B.replaceChildren(); $('keys').replaceChildren(); $('pal').replaceChildren(); $('pal').hidden = !m.kind;
  if (isWord(m)) drawWord(B, s); else if (m.kind) drawCode(B, s); else drawLantern(B, s);
  fit(); if (s.phase !== 'play') finish(s); else $('overlay').hidden = true;
  const st = $('stage'); if (m.trick) st.scrollTop = st.scrollHeight;
}
function drawWord(B, s) {
  B.style.display = 'grid'; B.style.gridTemplateColumns = s.boards > 1 ? '1fr 1fr' : '1fr'; B.style.gap = '12px';
  const n = s.tries || Math.max(6, s.rows.length + (s.phase === 'play' ? 1 : 0));
  for (let b = 0; b < s.boards; b++) { const bd = el('div', 'board'); bd.setAttribute('aria-label', 'Board ' + (b + 1) + (s.solved[b] >= 0 ? ' solved' : ''));
    for (let r = 0; r < n; r++) { const rw = el('div', 'rw'); const done = s.solved[b] >= 0 && r > s.solved[b];
      for (let i = 0; i < s.len; i++) { let c = 't', ch = ''; const t = el('div');
        if (r < s.rows.length && !done) { ch = s.rows[r][i]; const p = s.pats[r][b][i]; c += ' ' + p; if (r >= lastShown) { c += ' pop'; t.style.animationDelay = i * 90 + 'ms'; } t.setAttribute('aria-label', ch + ' ' + ({ g: 'right place', y: 'elsewhere', x: 'not in word' })[p]); }
        else if (r === s.rows.length && s.phase === 'play' && s.solved[b] < 0) { ch = s.cur[i] || ''; if (ch) c += ' f'; } else if (done) c += ' done';
        t.className = c; t.textContent = ch; rw.append(t); }
      bd.append(rw); }
    B.append(bd); }
  lastShown = s.rows.length; kb(s.keys);
}
function kb(marks) {
  const K = $('keys'); for (const row of ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-']) { const r = el('div', 'kr');
    for (const ch of row) { const b = el('button', (marks[ch] || '') + (ch === '+' || ch === '-' ? ' w' : ''), ch === '+' ? 'Enter' : ch === '-' ? '⌫' : ch); b.dataset.k = ch === '+' ? 'enter' : ch === '-' ? 'back' : ch; b.setAttribute('aria-label', ch === '+' ? 'Enter' : ch === '-' ? 'Backspace' : ch); r.append(b); } K.append(r); }
}
const peg = (v, kind) => { const b = el('button', 'peg' + (v == null ? '' : ' orb'), kind === 'digits' ? (v == null ? '' : String(v)) : v == null ? '' : SYMS[v]); if (v != null) b.style.setProperty('--c', kind === 'digits' ? '#cfc8ff' : COLS[v]); return b; };
function drawCode(B, s) {
  B.style.display = 'grid'; B.style.gridTemplateColumns = '1fr'; B.style.gap = '4px';
  for (let r = 0; r < s.tries; r++) { const rw = el('div', 'rw'); const code = r < s.rows.length ? s.rows[r] : r === s.rows.length && s.phase === 'play' ? codeCur : [];
    for (let i = 0; i < s.len; i++) { const p = peg(code[i], s.kind); p.dataset.slot = i; if (r === s.rows.length && s.phase === 'play') p.onclick = () => { codeCur.splice(i, 1); draw(); }; else p.disabled = true; p.setAttribute('aria-label', code[i] == null ? 'empty slot' : s.kind === 'digits' ? 'digit ' + code[i] : 'colour ' + (code[i] + 1)); rw.append(p); }
    const f = el('div', 'fb'); if (r < s.rows.length) { const [bl, wh] = s.fb[r]; f.setAttribute('aria-label', bl + ' in the right place, ' + wh + ' elsewhere'); for (let i = 0; i < bl; i++) f.append(el('i', 'b')); for (let i = 0; i < wh; i++) f.append(el('i')); } rw.append(f); B.append(rw); }
  const pal = $('pal'); for (let v = 0; v < s.symbols; v++) { const p = peg(v, s.kind); p.dataset.v = v; p.setAttribute('aria-label', s.kind === 'digits' ? 'digit ' + v : 'colour ' + (v + 1)); pal.append(p); }
  const ok = el('button', '', 'Check'); ok.dataset.k = 'enter'; const bk = el('button', '', '⌫'); bk.dataset.k = 'back'; bk.setAttribute('aria-label', 'Backspace'); pal.append(bk, ok);
}
function drawLantern(B, s) {
  B.style.display = 'block'; const l = el('div', 'lant'); for (let i = 0; i < s.lives; i++) l.append(lantern(i < s.left, i)); l.setAttribute('aria-label', s.left + ' of ' + s.lives + ' lanterns lit');
  const p = el('div', 'pat'); for (const ch of s.pattern) p.append(el('span', ch === '_' ? 'blank' : '', ch === '_' ? '' : ch)); p.setAttribute('aria-label', 'Word: ' + [...s.pattern].map((c) => (c === '_' ? 'blank' : c)).join(' '));
  B.append(l, p, el('div', 'miss', s.misses.length ? 'Missed: ' + s.misses.join(' ').toUpperCase() : ''));
  if (s.won) rise(); const marks = {}; for (const ch of s.tried) marks[ch] = s.misses.includes(ch) ? 'x' : 'g'; kb(marks); document.querySelectorAll('#keys button.w').forEach((b) => { b.hidden = true; });
}
// A paper lantern drawn in SVG: ribbed body, cap, tassel, and a flame that flickers while it is lit.
const NS = 'http://www.w3.org/2000/svg', sv = (tag, at, kids = []) => { const n = document.createElementNS(NS, tag); for (const k of Object.keys(at)) n.setAttribute(k, at[k]); n.append(...kids); return n; };
function lantern(on, i) {
  const id = 'lg' + i, svg = sv('svg', { viewBox: '0 0 40 56', width: '40', height: '56', class: 'lt' + (on ? ' on' : ''), 'aria-hidden': 'true' });
  const defs = sv('defs', {}, [sv('radialGradient', { id, cx: '50%', cy: '45%', r: '60%' }, [sv('stop', { offset: '0', 'stop-color': on ? '#ffe9a8' : '#5a5578' }), sv('stop', { offset: '.55', 'stop-color': on ? '#ff9a3d' : '#3b3656' }), sv('stop', { offset: '1', 'stop-color': on ? '#c22f3a' : '#26223d' })])]);
  svg.append(defs, sv('line', { x1: 20, y1: 0, x2: 20, y2: 8, stroke: '#a58bff', 'stroke-width': 1.5 }), sv('rect', { x: 13, y: 7, width: 14, height: 5, rx: 2, fill: on ? '#ffd86b' : '#4a4570' }),
    sv('ellipse', { cx: 20, cy: 28, rx: 16, ry: 17, fill: 'url(#' + id + ')', stroke: on ? '#ffd86b' : '#4a4570', 'stroke-width': 1.2 }),
    ...[-9, -4.5, 0, 4.5, 9].map((dx) => sv('path', { d: 'M' + (20 + dx * 0.4) + ' 11.5 Q' + (20 + dx * 1.7) + ' 28 ' + (20 + dx * 0.4) + ' 44.5', fill: 'none', stroke: on ? '#a8242f' : '#2c2848', 'stroke-width': 0.9, opacity: 0.7 })),
    sv('rect', { x: 13, y: 43, width: 14, height: 5, rx: 2, fill: on ? '#ffd86b' : '#4a4570' }), sv('line', { x1: 20, y1: 48, x2: 20, y2: 55, stroke: on ? '#ffd86b' : '#4a4570', 'stroke-width': 1.5 }));
  if (on) svg.append(sv('ellipse', { cx: 20, cy: 28, rx: 4, ry: 6, fill: '#fff6cf', class: 'flame' }));
  return svg;
}
function rise() { document.querySelectorAll('.lt.on').forEach((n, i) => { n.style.animationDelay = i * 90 + 'ms'; n.classList.add('rise'); }); }

// ---------- the sky behind everything, and star bursts on a win ----------
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sky = $('sky'), skx = sky.getContext('2d'), fx = $('fx'), fxx = fx.getContext('2d'); let stars = [], shoot = null, parts = [], fxOn = false;
function sizeCanvases() { const d = Math.min(2, devicePixelRatio || 1); for (const c of [sky, fx]) { c.width = Math.floor(innerWidth * d); c.height = Math.floor(innerHeight * d); } skx.setTransform(d, 0, 0, d, 0, 0); fxx.setTransform(d, 0, 0, d, 0, 0);
  stars = Array.from({ length: Math.round(innerWidth * innerHeight / 5500) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: Math.random() * 1.3 + 0.3, z: Math.random() * 0.8 + 0.2, p: Math.random() * 6.28, hue: Math.random() < 0.2 ? '#bfa8ff' : Math.random() < 0.3 ? '#9fc4ff' : '#ffffff' })); }
function drawSky(t) {
  skx.clearRect(0, 0, innerWidth, innerHeight); const g = skx.createRadialGradient(innerWidth * 0.5, innerHeight * 0.3, 10, innerWidth * 0.5, innerHeight * 0.3, Math.max(innerWidth, innerHeight) * 0.8); g.addColorStop(0, '#1b1440'); g.addColorStop(0.6, '#0a0820'); g.addColorStop(1, '#05040c'); skx.fillStyle = g; skx.fillRect(0, 0, innerWidth, innerHeight);
  for (const s of stars) { const a = REDUCED ? 0.8 : 0.45 + 0.55 * Math.sin(t / 900 * s.z + s.p), y = (s.y + (REDUCED ? 0 : t * 0.004 * s.z)) % innerHeight; skx.globalAlpha = a; skx.fillStyle = s.hue; skx.beginPath(); skx.arc(s.x, y, s.r, 0, 6.283); skx.fill(); if (s.r > 1.2) { skx.globalAlpha = a * 0.25; skx.beginPath(); skx.arc(s.x, y, s.r * 3, 0, 6.283); skx.fill(); } }
  skx.globalAlpha = 1;
  if (!REDUCED) { if (!shoot && Math.random() < 0.004) shoot = { x: Math.random() * innerWidth * 0.8, y: Math.random() * innerHeight * 0.4, vx: 6 + Math.random() * 4, vy: 2.5 + Math.random() * 2, life: 1 };
    if (shoot) { const n = shoot; const gr = skx.createLinearGradient(n.x, n.y, n.x - n.vx * 9, n.y - n.vy * 9); gr.addColorStop(0, 'rgba(255,255,255,' + n.life + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); skx.strokeStyle = gr; skx.lineWidth = 2; skx.beginPath(); skx.moveTo(n.x, n.y); skx.lineTo(n.x - n.vx * 9, n.y - n.vy * 9); skx.stroke(); n.x += n.vx; n.y += n.vy; n.life -= 0.015; if (n.life <= 0) shoot = null; } }
}
let lastSky = 0; function skyLoop(t) { if (!document.hidden && t - lastSky > 33) { lastSky = t; drawSky(t); } if (!REDUCED) requestAnimationFrame(skyLoop); }
const starPath = (c, x, y, r, rot) => { c.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = rot + i * Math.PI / 5 - Math.PI / 2; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); };
function burst(x, y, n, colors) { if (REDUCED) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 6; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, r: 4 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, life: 1, c: colors[i % colors.length] }); } if (!fxOn) { fxOn = true; requestAnimationFrame(fxLoop); } }
function fxLoop() { fxx.clearRect(0, 0, innerWidth, innerHeight); parts = parts.filter((p) => p.life > 0);
  for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.vx *= 0.99; p.rot += p.vr; p.life -= 0.012; fxx.globalAlpha = Math.max(0, p.life); fxx.shadowColor = p.c; fxx.shadowBlur = 12; fxx.fillStyle = p.c; starPath(fxx, p.x, p.y, p.r, p.rot); fxx.fill(); }
  fxx.globalAlpha = 1; fxx.shadowBlur = 0; if (parts.length) requestAnimationFrame(fxLoop); else fxOn = false; }
function celebrate() { const r = $('stage').getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height * 0.35; burst(cx, cy, 70, ['#ffd86b', '#6be6a2', '#b48bff', '#6bb7ff', '#ff6b8b']); setTimeout(() => burst(cx - 90, cy + 30, 30, ['#ffd86b', '#fff']), 220); setTimeout(() => burst(cx + 90, cy + 30, 30, ['#6bb7ff', '#fff']), 380); }
sizeCanvases(); drawSky(0); requestAnimationFrame(skyLoop); addEventListener('resize', () => { sizeCanvases(); drawSky(performance.now()); });

function fit() {
  const st = $('stage'), s = cur.g.state, B = $('boards'), W0 = st.clientWidth, H0 = st.clientHeight; let t = 44;
  if (isWord(cur.m)) { const c = s.boards > 1 ? 2 : 1, n = s.tries || Math.max(6, s.rows.length + 1), per = s.boards > 2 ? 2 : 1;
    t = Math.min(c === 1 ? 62 : 46, ((W0 - (c - 1) * 12) / c - (s.len - 1) * 4) / s.len, (H0 - (per - 1) * 12) / (per * n) - 4); if (cur.m.trick) t = Math.max(t, 36); }
  else if (cur.m.kind) t = Math.min(46, (H0 - 4 * s.tries) / s.tries - 2, (W0 - 120) / s.len - 6);
  B.style.setProperty('--t', Math.max(20, Math.floor(t)) + 'px'); document.body.style.setProperty('--k', Math.max(26, Math.min(42, Math.floor((Math.min(W0, 740) - 40) / 10))) + 'px');
}
function finish(s) {
  record(); const o = $('overlay'), m = cur.m; o.replaceChildren(); const sec = cur.g.secret();
  const ans = Array.isArray(sec) ? (m.kind ? sec.map((v) => (m.kind === 'digits' ? v : SYMS[v])).join(' ') : sec.map((c) => c.toUpperCase()).join(', ')) : typeof sec === 'string' ? sec.toUpperCase() : '';
  const score = s.mode === 'lantern' ? s.misses.length + (s.misses.length === 1 ? ' miss' : ' misses') : s.score + ' ' + (m.trick ? 'guesses' : 'tries');
  o.append(el('h2', '', s.won ? 'Cracked! ' + score : 'Not this time'), el('p', '', (s.won ? '' : 'It was ') + (ans ? (s.won ? 'The answer: ' : '') + ans + '. ' : '') + (cur.coached ? 'Coach used ' + cur.coached + ' time' + (cur.coached > 1 ? 's' : '') + '.' : 'No coach.')));
  const r = el('div', 'row'); const cp = el('button', '', 'Copy result'); cp.onclick = () => { navigator.clipboard.writeText(shareOf(s)).then(() => { $('msg').textContent = 'Copied. It shows shapes only, no letters.'; }, () => { $('msg').textContent = 'Could not copy here.'; }); };
  const nw = el('button', '', cur.daily ? 'Free play' : 'New game'); nw.onclick = () => { if (cur.daily) open(cur.m.id, false); else fresh(); }; r.append(cp, nw); o.append(r); o.hidden = false;
}
function shareOf(s) {
  const tag = (cur.daily ? cur.day : 'free') + (cur.coached ? ' (coach)' : '');
  if (isWord(cur.m)) return shareText(s, cur.m.name + ' ' + tag).replace('Starcode ' + cur.m.name + ' ' + tag, 'Starcode ' + cur.m.name + ' ' + tag);
  if (cur.m.kind) return 'Starcode ' + cur.m.name + ' ' + tag + ' ' + (s.won ? s.score : 'X') + '/' + s.tries + '\n' + s.fb.map(([b, w]) => '●'.repeat(b) + '○'.repeat(w) || '·').join('\n');
  return 'Starcode Lantern ' + tag + ' ' + (s.won ? s.misses.length + ' misses' : 'X') + '\n' + '🏮'.repeat(s.left) + '·'.repeat(s.lives - s.left);
}

// ---------- input ----------
function press(k) {
  if (!cur || !$('panel').hidden) return; const g = cur.g, s = g.state, m = cur.m; if (s.phase !== 'play') return;
  if (isWord(m)) { if (k === 'enter') { const r = g.enter(); if (!r.ok) beep(160); else beep(520); } else if (k === 'back') g.back(); else if (g.type(k)) beep(420, 0.03); }
  else if (m.kind) { if (k === 'back') codeCur.pop(); else if (k === 'enter') { if (codeCur.length < s.len) s.msg = 'Fill every slot'; else { const r = g.guess(codeCur); if (r.ok) { codeCur = []; beep(520); } else beep(160); } } else if (/^v\d$/.test(k)) { const v = +k.slice(1); if (v < s.symbols && codeCur.length < s.len) codeCur.push(v); } }
  else if (/^[a-z]$/.test(k)) { const r = g.guess(k); if (r.ok) beep(r.hit ? 620 : 220, 0.05); else s.msg = r.reason; }
  draw(); persist();
}
document.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!cur) return;
  const m = cur.m; if (k === 'Enter') { if (e.target && e.target.tagName === 'BUTTON') return; press('enter'); } else if (k === 'Backspace') press('back'); else if (m.kind && /^\d$/.test(k)) press('v' + (m.kind === 'digits' ? k : String(+k - 1))); else if (/^[a-z]$/.test(k) && !m.kind) press(k); });
$('keys').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) press(b.dataset.k); });
$('pal').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k) press(b.dataset.k); else press('v' + b.dataset.v); });
$('coach').onclick = () => { if (cur.g.state.phase !== 'play') return; const c = cur.g.coach(); cur.coached++; $('live').textContent = 'Coach: ' + c.say; persist(); };
$('daily').onclick = () => open(cur.m.id, !cur.daily);
$('new').onclick = () => { const s = cur.g.state; if (s.phase === 'play' && (s.rows ? s.rows.length : s.tried.length) > 0 && Date.now() - sure > 3000) { sure = Date.now(); $('msg').textContent = 'Tap New again to abandon this round.'; return; } sure = 0; fresh(); };
$('mode').onclick = () => { const o = $('overlay'); o.replaceChildren(el('h2', '', 'Pick a game'), el('p', '', 'Your round is saved and comes back when you do.')); const col = el('div', 'row');
  for (const m of MODES) { const b = el('button', '', m.name); b.title = m.line; b.onclick = () => { o.hidden = true; open(m.id, prefs.daily && cur.daily); }; col.append(b); } o.append(col, el('p', '', ''), (() => { const x = el('button', '', 'Close'); x.onclick = () => { o.hidden = true; if (cur.g.state.phase !== 'play') finish(cur.g.state); }; return x; })()); o.hidden = false; };
$('stats').onclick = () => { const p = $('panel'); if (!p.hidden) { p.hidden = true; return; } p.replaceChildren(el('h2', '', 'Stats')); const t = el('table');
  for (const m of MODES) { const b = stats.modes[m.id]; if (!b) continue; const tr = el('tr'); tr.append(el('td', '', m.name), el('td', '', b.won + '/' + b.played + ' won · streak ' + b.streak + ' · best ' + b.maxStreak + ' · fewest ' + (b.best == null ? '-' : b.best))); t.append(tr); }
  const ds = el('tr'); ds.append(el('td', '', 'Daily streak'), el('td', '', String(dailyStreak()))); t.append(ds); p.append(t);
  const b = stats.modes[cur.m.id]; if (b && Object.keys(b.dist).length) { p.append(el('p', '', cur.m.name + ': how many it took')); const d = el('div', 'dist'); const mx = Math.max(...Object.values(b.dist)); for (const k of Object.keys(b.dist).sort((a, c) => a - c)) { const bar = el('b', '', String(b.dist[k])); bar.style.width = Math.max(8, 100 * b.dist[k] / mx) + '%'; d.append(el('span', '', k), bar); } p.append(d); }
  for (const [key, label] of [['hard', 'Hard mode (new rounds): reuse every hint'], ['hc', 'High-contrast colours']]) { const l = el('label', '', label), c = el('input'); c.type = 'checkbox'; c.checked = !!prefs[key]; c.onchange = () => { prefs[key] = c.checked; savePrefs(); document.body.classList.toggle('hc', prefs.hc); }; l.append(c); p.append(l); }
  const snd = el('label', '', 'Sound'), sc = el('input'); sc.type = 'checkbox'; sc.checked = ST.getItem(SOUND) === '1'; sc.onchange = () => { try { ST.setItem(SOUND, sc.checked ? '1' : '0'); } catch (_) { /* none */ } }; snd.append(sc); p.append(snd);
  const x = el('button', '', 'Close'); x.onclick = () => { p.hidden = true; }; p.append(x); p.hidden = false; };
addEventListener('resize', () => cur && fit());

// What an agent can read and do: the board without the secret, plus the same moves a player has.
const view = () => { if (!cur) return null; const s = cur.g.state; return { game: cur.m.id, daily: cur.daily, day: cur.day, coached: cur.coached, codeCur: codeCur.slice(), ...JSON.parse(JSON.stringify(s)) }; };
Object.defineProperty(window, 'starcode', { value: { get state() { return view(); }, press, coach: () => { cur.coached++; return cur.g.coach(); }, open, modes: MODES.map((m) => m.id), secret: () => cur.g.secret() }, configurable: true });

(async () => { W = await import('/lib/starcode/words.js'); const q = new URLSearchParams(location.search); const id = q.get('mode') || prefs.mode, d = q.has('daily') ? q.get('daily') !== '0' : prefs.daily; open(modeOf(id).id, d); })();
// one state shape for agents and the readout panel (games/verse-play.js)
window.verseGame && window.verseGame.register({ title: 'Starcode', state: () => { const s = cur && cur.g && cur.g.state; return s ? { phase: s.phase, over: s.phase !== 'play', mode: cur.m.id, ownDaily: !!cur.daily, rows: s.rows, marks: s.pats, tries: s.tries || null } : { phase: 'loading' }; } });
