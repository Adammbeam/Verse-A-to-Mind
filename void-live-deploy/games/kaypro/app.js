// Beacon Keeper in the browser: a green-phosphor terminal over lib/kaypro. The page keeps no rules of its own;
// it types commands in, prints the answers, autosaves after every move, and offers tap shortcuts for a phone.
import { createGame } from '/lib/kaypro/engine.js';
import { WORLD } from '/lib/kaypro/world.js';

const $ = (id) => document.getElementById(id);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* a private window may refuse; the game still plays */ } } };
const AUTO = 'a2m.kaypro.autosave.v1', SLOT = 'a2m.kaypro.slot.', SCAN = 'a2m.kaypro.scan.v1';
const io = { save: (slot, text) => store.set(SLOT + slot, text), load: (slot) => store.get(SLOT + slot) };
const log = $('log'), inp = $('in'), typed = $('typed');
let g, buf = '', hist = [], hpos = 0;

function start(seed, saved) {
  g = createGame(WORLD, { seed, io });
  log.textContent = '';
  if (saved) { g.load(saved); print('Welcome back. Your game was saved where you left it.'); print(g.run('look')); } else print(g.intro());
  paint();
}
function print(text, cls = 'ln') {
  if (!text) return;
  const el = document.createElement(cls === 'map' ? 'pre' : 'div');
  el.className = cls; el.textContent = text; log.append(el);
  log.scrollTop = log.scrollHeight;
}
function paint() {
  const s = g.state, r = WORLD.rooms[s.room];
  $('room').textContent = r.name.toUpperCase(); $('score').textContent = 'Score ' + s.score + '/' + WORLD.max + '  Moves ' + s.moves;
  const chips = $('nouns'); chips.textContent = '';
  for (const n of g.nouns()) { const b = btn(n.name, () => add(n.word)); if (n.held) b.className = 'held'; chips.append(b); }
  typed.textContent = buf;
}
const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; return b; };
function add(word) { buf = (buf && !buf.endsWith(' ') ? buf + ' ' : buf) + word + ' '; inp.value = buf; typed.textContent = buf; }
function submit(line = buf) {
  line = line.trim(); buf = ''; inp.value = ''; typed.textContent = '';
  if (!line) return '';
  hist.push(line); hpos = hist.length;
  print('> ' + line, 'ln me');
  const out = g.run(line);
  print(out, /^\s*(map|m)\s*$/i.test(line) ? 'map' : 'ln');
  store.set(AUTO, JSON.stringify({ seed: g.state.seed, snap: g.snap() }));
  paint();
  return out;
}
inp.addEventListener('input', () => { buf = inp.value; typed.textContent = buf; });
inp.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); submit(); }
  else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hpos = Math.max(0, hpos - 1); buf = inp.value = hist[hpos]; typed.textContent = buf; }
  else if (e.key === 'ArrowDown') { e.preventDefault(); hpos = Math.min(hist.length, hpos + 1); buf = inp.value = hist[hpos] || ''; typed.textContent = buf; }
});
$('go').onclick = () => submit();
$('line').addEventListener('click', () => inp.focus());
for (const d of ['N', 'S', 'E', 'W', 'U', 'D']) $('dirs').append(btn(d, () => submit(d)));
for (const [label, line] of [['Look', 'look'], ['Inv', 'inventory'], ['Hint', 'hint'], ['Map', 'map'], ['Undo', 'undo'], ['Yes', 'yes']]) $('dirs').append(btn(label, () => submit(line)));
for (const v of ['take', 'examine', 'open', 'read', 'wear', 'push', 'pull', 'clean', 'give', 'put', 'use']) $('verbs').append(btn(v, () => { buf = v + ' '; inp.value = buf; typed.textContent = buf; }));
for (const p of ['in', 'on', 'to', 'with']) $('verbs').append(btn(p, () => add(p)));
$('save').onclick = () => { print(g.run('save')); };
$('load').onclick = () => { print(g.run('load')); paint(); };
$('new').onclick = () => { if (confirm('Start a new game? Your autosave will be replaced.')) { print(g.run('restart')); store.set(AUTO, ''); paint(); } };
const scan = $('scan'), setScan = (on) => { document.body.classList.toggle('scan', on); scan.classList.toggle('on', on); scan.setAttribute('aria-pressed', String(on)); store.set(SCAN, on ? '1' : '0'); };
scan.onclick = () => setScan(!document.body.classList.contains('scan'));
setScan(store.get(SCAN) === '1');

const q = new URLSearchParams(location.search), fromUrl = Number(q.get('seed'));
let saved = null;
try { saved = JSON.parse(store.get(AUTO) || 'null'); } catch (_) { saved = null; }
const wantSeed = Number.isInteger(fromUrl) && q.get('seed') !== null;
if (saved && saved.snap && (!wantSeed || saved.seed === fromUrl)) start(saved.seed, saved.snap);
else if (wantSeed) start(fromUrl, null);
else start(Math.floor(Date.now() / 1000) % 100000, null);
if (!matchMedia('(pointer: coarse)').matches) inp.focus();

// Agents: window.beaconKeeper.state is the game as plain data; send(line) types one command exactly as a player would and returns the answer;
// newGame(seed) starts over. Its shape follows window.cometChase (title, state, input, newGame). Idea and first test: Beam.
window.beaconKeeper = {
  get state() { const s = g.state; return { title: 'Beacon Keeper', seed: s.seed, room: s.room, roomName: WORLD.rooms[s.room].name, score: s.score, max: WORLD.max, moves: s.moves, won: s.won, held: g.nouns().filter((n) => n.held).map((n) => n.name), nouns: g.nouns().map((n) => n.name), lit: ['lens', 'crystal', 'cell', 'fork'].filter((id) => s.loc[id] === 'in:beacon') }; },
  send: (line) => submit(String(line)),
  newGame(seed = Math.floor(Date.now() / 1000) % 100000) { store.set(AUTO, ''); start(seed, null); return this.state; },
};
