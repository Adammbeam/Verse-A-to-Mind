// One How to play card and a Start button, before the first move. A ?probe= link (the fun check) starts at once.

export const HOW = {
  'null-sweep': { title: 'Null Sweep', lines: ['Tap a cell to open it. The first tap is always safe.', 'Switch on Flag to mark a mine.', 'Open every safe cell.'] },
  'merge-void': { title: 'Merge Verse', lines: ['Swipe or use the arrow keys to slide the board.', 'Two tiles of the same number fuse.', 'There is no timer.'] },
  snake: { title: 'Verse Snake', lines: ['Arrows or WASD turn the snake. A swipe works too.', 'The edges wrap. Do not hit yourself.', 'Golden fruit is worth three.'] },
  pong: { title: 'Verse Pong', lines: ['You are the left paddle. W/S, arrows, or drag.', 'Verse plays the right paddle.', 'First to 7. The ball speeds up.'] },
  'dim-void': { title: 'Dim the Verse', lines: ['Tap a lamp. It flips, and so do its neighbours.', 'Put every lamp out.', 'Fewer moves is better.'] },
  jrpg: { title: 'Verse JRPG', lines: ['Arrows walk. Enter talks and confirms.', 'Fight with the menu: strike, skill, mend, brace.', 'Save keeps this chapter on the device.'] },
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

/** Shows How to play and Start. Calls onStart when play may begin. A probe link starts immediately. */
export function howToStart(id, onStart) {
  const spec = HOW[id] || { title: 'Game', lines: ['Press Start when you are ready.'] };
  const go = () => { if (typeof document !== 'undefined') document.documentElement.dataset.versePlay = '1'; if (onStart) onStart(); };
  if (typeof document === 'undefined' || !shouldWait(location.search)) { go(); return null; }
  style();
  const box = document.createElement('div');
  box.className = 'how-start';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'How to play');
  const card = document.createElement('div');
  card.className = 'how-start-card';
  const h = document.createElement('h2');
  h.textContent = 'How to play';
  const name = document.createElement('p');
  name.className = 'how-start-title';
  name.textContent = spec.title;
  const ul = document.createElement('ul');
  for (const line of spec.lines) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Start';
  btn.addEventListener('click', (e) => { e.stopPropagation(); box.remove(); go(); });
  card.append(h, name, ul, btn);
  box.append(card);
  document.body.append(box);
  return box;
}
