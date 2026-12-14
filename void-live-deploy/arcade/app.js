import { drive } from '/lib/studio-play.js';
import { HOST } from '/arcade/host.js';
import { GAMES, MORE, labelOf } from '/lib/arcade-list.js';
import { limitLine } from '/lib/daily-challenge.js';

const $ = (id) => document.getElementById(id);
const games = $('games'), play = $('play'), how = $('how');
let round = 0;

function paint(id) {
  const game = HOST[id];
  play.textContent = '';
  const mine = ++round;
  const el = document.createElement('div');
  el.tabIndex = 0;
  const stage = document.createElement('div'); stage.className = 'stage';
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = game.W * dpr; cv.height = game.H * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const full = document.createElement('button'); full.type = 'button'; full.className = 'g-btn full'; full.textContent = '⛶'; full.setAttribute('aria-label', 'Full screen');
  full.addEventListener('click', () => { const go = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (go && go.catch) go.catch(() => {}); });
  stage.append(cv, full);
  const again = document.createElement('button'); again.type = 'button'; again.className = 'g-btn'; again.textContent = 'New game'; again.hidden = true;
  el.append(stage, again);
  play.append(el);
  let raf = 0;
  const card = {
    el, cv, ctx, status: null, why: null, again,
    start(fn) { const loop = () => { if (mine !== round) return; raf = requestAnimationFrame(loop); fn(); }; raf = requestAnimationFrame(loop); },
    stage, local(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * game.W / Math.max(1, r.width), y: (e.clientY - r.top) * game.H / Math.max(1, r.height) }; },
  };
  drive(card, game, { fly: !!game.fly, tap: !!game.tap, canvasHud: true });
  stage.scrollIntoView({ block: 'start' });
  el.focus({ preventScroll: true });
}

function mark(id) {
  for (const b of games.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === id ? 'true' : 'false');
}

function chip(row, box) {
  const label = labelOf(row);
  const fill = (el) => {
    el.dataset.id = row.id; el.title = row.line;
    const name = document.createElement('span'); name.textContent = label;
    const blurb = document.createElement('span'); blurb.className = 'blurb'; blurb.textContent = row.line;
    el.append(name, blurb);
  };
  if (row.where === 'here' && HOST[row.id]) {
    const b = document.createElement('button');
    b.type = 'button'; fill(b);
    b.addEventListener('click', () => {
      how.textContent = row.line; mark(row.id);
      const q = new URLSearchParams(location.search);
      if (q.get('play') !== row.id) history.replaceState(null, '', '/arcade/?play=' + encodeURIComponent(row.id));
      paint(row.id);
    });
    box.append(b);
    return;
  }
  const a = document.createElement('a');
  a.className = 'chip'; a.href = row.where; fill(a);
  box.append(a);
}
for (const row of GAMES) chip(row, games);
const more = $('more');
if (more) for (const row of MORE) chip(row, more);

const open = new URLSearchParams(location.search).get('play');
const opened = GAMES.find((row) => row.id === open && row.where === 'here' && HOST[row.id]);
if (opened) { how.textContent = opened.line; mark(open); paint(open); }
else how.textContent = 'Each game is listed once. vs Verse means Verse plays the other side. solo means it is just you.';
async function dailyBoard() {
  const box = $('daily'); if (!box) return;
  const res = await fetch('/api/daily').then((r) => r.ok ? r.json() : null).catch(() => null);
  if (!res || !res.ok || !res.game) return;
  box.hidden = false;
  $('daily-game').textContent = res.game.name + '. ' + res.game.hint + '. ' + limitLine(res.game);
  const go = $('daily-go'); go.href = res.game.href; go.textContent = 'Play ' + res.game.name;
  const score = $('daily-score'); score.max = String(res.game.max);
  const ol = $('daily-top'); ol.replaceChildren();
  const rows = res.top && res.top.length ? res.top : [];
  if (!rows.length) { const li = document.createElement('li'); li.textContent = 'No scores yet today.'; li.style.listStyle = 'none'; ol.append(li); }
  for (const row of rows) { const li = document.createElement('li'); li.textContent = row.name + ' — ' + row.score; ol.append(li); }
  const y = res.yesterday;
  $('daily-yest').textContent = y ? 'Yesterday’s winner (' + y.game + '): ' + y.name + ' — ' + y.score : 'No winner recorded yesterday.';
  $('daily-form').onsubmit = async (e) => {
    e.preventDefault();
    const sent = await fetch('/api/daily', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: res.game.id, name: $('daily-name').value, score: Number(score.value) }) });
    const j = await sent.json().catch(() => ({}));
    $('daily-note').textContent = j.ok ? 'Saved at ' + j.score + '.' : (j.error || 'Could not save that.');
    if (j.ok) dailyBoard();
  };
}
dailyBoard();
const find = $('find');
// the chips set their own display, so the hidden attribute alone did not hide them: hide with style, check every word, and say when nothing matches
const findNote = document.createElement('p'); findNote.id = 'find-none'; findNote.hidden = true; findNote.textContent = 'No game matches that. Try another word.';
if (find) find.closest('label').after(findNote);
if (find) find.addEventListener('input', () => {
  const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const el of document.querySelectorAll('#games button, #games a, #more a, .games-all li')) {
    const hay = ((el.textContent || '') + ' ' + (el.title || '') + ' ' + (el.dataset.id || '') + ' ' + (el.querySelector('a')?.getAttribute('href') || '')).toLowerCase().replace(/-/g, ' ');
    const hit = words.every((w) => hay.includes(w.replace(/-/g, ' ')));
    el.style.display = hit ? '' : 'none';
    if (hit && !el.matches('.games-all li')) shown++;
  }
  findNote.hidden = !words.length || shown > 0;
  const all = document.querySelector('.games-all'); if (all && words.length) all.open = true;
});
