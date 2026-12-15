// One How to play card and a Start button, before the first move, on a game's own page. A ?probe= link (the fun check) starts at once.
// A game card on the homepage never opens this by itself: its own "How to play" button calls helpDialog, and only a click opens it.
// There is only ever one dialog: opening it again replaces the one that is up. Escape, the close button, the backdrop and Start all remove it.

export const HOW = {
  'null-sweep': { title: 'Null Sweep', lines: ['Tap a cell to open it. The first tap is always safe.', 'Switch on Flag to mark a mine.', 'Open every safe cell.'] },
  'merge-void': { title: 'Merge Verse', lines: ['Swipe or use the arrow keys to slide the board.', 'Two tiles of the same number fuse.', 'There is no timer.'] },
  snake: { title: 'Verse Snake', lines: ['Arrows or WASD turn the snake. A swipe works too.', 'The edges wrap. Do not hit yourself.', 'Golden fruit is worth three.'] },
  pong: { title: 'Verse Pong', lines: ['You are the left paddle. W/S, arrows, or drag.', 'Verse plays the right paddle.', 'First to 7. The ball speeds up.'] },
  'dim-void': { title: 'Dim the Verse', lines: ['Tap a lamp. It flips, and so do its neighbours.', 'Put every lamp out.', 'Fewer moves is better.'] },
  jrpg: { title: 'Lantern Kingdom', lantern: true, lines: ['Arrows walk. Enter talks and confirms.', 'Fight with the menu: strike, skill, mend, brace.', 'Save keeps this chapter on the device.'] },
  roguelike: { title: 'Voidspire Descent', lines: ['You are the gold square marked YOU.', 'Arrows or WASD move. Bump an enemy to strike.', 'A red box is where a hit is coming. Step aside.'] },
  'void-breaker': { title: 'Verse Breaker', lines: ['Move with the mouse, a finger, or the arrow keys.', 'Space or a tap launches the ball.', 'Clear the wall. Catch the falling gifts.'] },
  adventure: { title: 'Verse Adventure', lines: ['Read the page, then pick a choice.', 'Keys 1 to 6 pick a choice. Enter picks the first.', 'Save keeps the run on this device.'] },
  'orbit-catch': { title: 'Orbit Catch', lines: ['Move left and right. Tap a side or use the arrow keys.', 'Catch the stars.', 'Avoid the rocks.'] },
  connect4: { title: 'Four in a Row', lines: ['You are red. Tap a column to drop a disc.', 'Verse plays yellow and says why.', 'Line up four across, down, or diagonal.'] },
  tictactoe: { title: 'Tic-tac-toe', lines: ['You are X and go first.', 'Tap an empty square.', 'Three in a row wins. Verse plays O.'] },
  'debris-field': { title: 'Debris Field', lines: ['Arrows or WASD move. The ship fires by itself.', 'The pointer aims. Shift or space dashes.', 'Beat Verse’s three marks. You have three lives.'] },
  'gap-glide': { title: 'Gap Glide', lines: ['Tap or press space to lift.', 'You have three lives. The gates tighten.', 'Beat Verse’s score.'] },
};

const CSS = '.how-start{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,4,12,.82)}'
  + '.how-start-card{width:min(100%,420px);background:#141028;color:#f4f1ea;border:1px solid #7aa7ff;border-radius:16px;padding:16px 18px;font:16px/1.45 system-ui,sans-serif}'
  + '.how-start-card h2{margin:0 0 4px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#b79bff}'
  + '.how-start-card .how-start-title{margin:0 0 8px;font-size:22px;font-weight:700}'
  + '.how-start-card ul{margin:0 0 14px;padding-left:18px}'
  + '.how-start-card li{margin:4px 0}'
  + '.how-start-card .how-start-x{position:absolute;top:8px;right:8px;width:44px;background:rgba(255,255,255,.1);color:#f4f1ea;font-size:22px;line-height:1}'
  + '.how-start-card{position:relative}'
  + '.how-start-btn{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:inherit;border-radius:999px;padding:3px 10px;font:600 11px/1.6 system-ui,sans-serif;cursor:pointer}'
  + '.how-start-card button{font:inherit;font-weight:700;min-height:44px;min-width:44px;width:100%;border:0;border-radius:12px;background:#7af5ff;color:#141028;cursor:pointer}';

export function shouldWait(search) {
  return !/(?:^|[?&])probe(?:=|&|$)/.test(String(search || ''));
}

export function playing() {
  return typeof document !== 'undefined' && document.documentElement.dataset.versePlay === '1';
}

function style() {
  if (document.getElementById('how-start-style')) return;
  const s = document.createElement('style');
  s.id = 'how-start-style';
  s.textContent = CSS;
  document.head.append(s);
}

/** Removes the How to play dialog if one is up (there is never more than one). */
export function closeHowTo() {
  if (typeof document === 'undefined') return;
  for (const b of document.querySelectorAll('.how-start')) { if (b._off) b._off(); b.remove(); }
}

function build(id, { start }) {
  const spec = HOW[id] || { title: 'Game', lines: ['Press Start when you are ready.'] };
  closeHowTo(); // never a second one on top of the first
  style();
  const box = document.createElement('div');
  box.className = 'how-start';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'How to play');
  const card = document.createElement('div');
  card.className = 'how-start-card';
  const h = document.createElement('h2');
  h.textContent = 'How to play';
  const name = document.createElement('p');
  name.className = 'how-start-title';
  name.textContent = spec.title;
  if (spec.lantern) { const lt = document.createElement('span'); lt.className = 'how-start-lantern'; lt.setAttribute('aria-hidden', 'true'); lt.textContent = '🏮'; lt.style.cssText = 'display:inline-block;margin-right:8px;filter:drop-shadow(0 0 6px #ffb347)'; name.prepend(lt); }
  const ul = document.createElement('ul');
  for (const line of spec.lines) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'how-start-go';
  btn.textContent = start ? 'Start' : 'Got it';
  const done = () => { if (box._off) box._off(); box.remove(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(); if (start) start(); } };
  box._off = () => { document.removeEventListener('keydown', onKey, true); box._off = null; };
  document.addEventListener('keydown', onKey, true);
  btn.addEventListener('click', (e) => { e.stopPropagation(); done(); if (start) start(); });
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'how-start-x'; x.textContent = '×'; x.setAttribute('aria-label', 'Close how to play');
  x.addEventListener('click', (e) => { e.stopPropagation(); done(); if (start) start(); });
  box.addEventListener('click', (e) => { if (e.target === box) { done(); if (start) start(); } }); // the backdrop
  card.append(x, h, name, ul, btn);
  box.append(card);
  document.body.append(box);
  try { btn.focus({ preventScroll: true }); } catch (_) { /* no focus */ }
  return box;
}

/** A game page's own How to play and Start, before the first move. Calls onStart when play may begin. A probe link starts immediately. */
export function howToStart(id, onStart) {
  const go = () => { if (typeof document !== 'undefined') document.documentElement.dataset.versePlay = '1'; if (onStart) onStart(); };
  if (typeof document === 'undefined' || !shouldWait(location.search)) { go(); return null; }
  return build(id, { start: go });
}

/** Opens the How to play dialog for a game card. Only a click on the card's own How to play button calls this. Never gates play. */
export function helpDialog(id) {
  if (typeof document === 'undefined') return null;
  return build(id, { start: null });
}

/** The small "How to play" button for a game card's head. Clicking it opens the one help dialog; nothing else does. */
export function helpButton(id) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'how-start-btn'; b.textContent = 'How to play';
  b.style.marginLeft = 'auto';
  style();
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', (e) => { e.stopPropagation(); helpDialog(id); });
  return b;
}
