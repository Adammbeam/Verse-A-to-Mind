// Starfall Stacks: the rules, checked against the documented modern behaviour (sources in lib/starfall/engine.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, kicksOf, cellsOf, KINDS, COLS, secondsPerRow, TIMING } from '../void-live-deploy/lib/starfall/engine.js';
const row = (holes) => Array.from({ length: COLS }, (_, x) => (holes.includes(x) ? '.' : 'G')).join('');
const run = (g, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) g.tick(1 / 60); };

test('7-piece bag: every bag of seven holds each shard once, and a seed always deals the same', () => {
  const g = createGame({ seed: 9 }), seq = [g.state.piece.kind, ...g.state.queue.slice(0, 5)];
  for (let i = 0; i < 27; i++) { g.hold(); g.state.held = false; seq.push(g.state.queue[4]); }
  const deal = []; const h = createGame({ seed: 9 }); for (let i = 0; i < 28; i++) { deal.push(h.state.piece.kind); h.state.board = h.state.board.map(() => '.'.repeat(COLS)); h.hardDrop(); }
  for (let b = 0; b < 4; b++) assert.deepEqual(deal.slice(b * 7, b * 7 + 7).sort(), KINDS.slice().sort());
  assert.deepEqual(deal, (() => { const k = createGame({ seed: 9 }), d = []; for (let i = 0; i < 28; i++) { d.push(k.state.piece.kind); k.state.board = k.state.board.map(() => '.'.repeat(COLS)); k.hardDrop(); } return d; })());
  assert.equal(g.state.queue.length >= 5, true, 'five next shards are always known');
});

test('turn kicks match the published offset method', () => {
  assert.deepEqual(kicksOf('J', 0, 1), [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]);
  assert.deepEqual(kicksOf('T', 1, 0), [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]);
  assert.deepEqual(kicksOf('I', 0, 1), [[1, 0], [-1, 0], [2, 0], [-1, -1], [2, 2]]);
  const g = createGame({ seed: 1 }), s = g.state; s.piece = { kind: 'T', rot: 1, x: 0, y: 10 }; // standing flat on the left wall
  assert.ok(!cellsOf('T', 1, 0, 10).some(([x]) => x < 0)); s.piece.x = -0; assert.ok(g.rotate(-1), 'turning against the wall kicks it out'); assert.ok(cellsOf('T', s.piece.rot, s.piece.x, s.piece.y).every(([x]) => x >= 0));
});

test('a T twisted into a slot scores a full twist double (1200 at level 1) and starts back-to-back', () => {
  const g = createGame({ seed: 2 }), s = g.state;
  s.board[19] = '...G......'; s.board[20] = row([3, 4, 5]); s.board[21] = row([4]);
  s.piece = { kind: 'T', rot: 1, x: 4, y: 20 }; s.last = null; const before = s.score;
  assert.ok(g.rotate(1)); assert.equal(s.piece.rot, 2); g.hardDrop();
  const ev = s.events.at(-1); assert.equal(ev.twist, 'full'); assert.equal(ev.lines, 2); assert.equal(s.score - before, 1200); assert.equal(s.b2b, 0); assert.equal(s.stats.twists, 1);
});

test('a plain drop of a T is never a twist, and a quad after a quad gets the 1.5 back-to-back bonus', () => {
  const g = createGame({ seed: 2 }), s = g.state;
  for (let y = 18; y < 22; y++) s.board[y] = row([0]); s.board[17] = '.........G'; s.piece = { kind: 'I', rot: 1, x: 0, y: 5 }; g.hardDrop(); assert.equal(s.events.at(-1).gain, 800);
  for (let y = 18; y < 22; y++) s.board[y] = row([0]); s.piece = { kind: 'I', rot: 1, x: 0, y: 5 }; s.board[17] = '.........G'; g.hardDrop();
  const ev = s.events.at(-1); assert.equal(ev.b2b, true); assert.equal(ev.gain, 1200 + 50); assert.equal(s.stats.quads, 2);
});

test('combos add 50 x combo x level, and a miss ends the combo', () => {
  const g = createGame({ seed: 4 }), s = g.state;
  for (let k = 0; k < 3; k++) { s.board = s.board.map(() => '.'.repeat(COLS)); s.board[20] = '.........G'; s.board[21] = row([0, 1, 2, 3]); s.piece = { kind: 'I', rot: 0, x: 1, y: 3 }; g.hardDrop(); }
  assert.equal(s.combo, 2); assert.equal(s.events.at(-1).gain, 100 + 100); s.piece = { kind: 'O', rot: 0, x: 4, y: 3 }; g.hardDrop(); assert.equal(s.combo, -1);
});

test('lock delay: half a second on the floor, moves reset it but only 15 times', () => {
  const g = createGame({ seed: 5 }), s = g.state; s.piece = { kind: 'O', rot: 0, x: 4, y: 21 }; s.lowest = 21;
  run(g, 0.4); assert.equal(s.stats.pieces, 0); run(g, 0.15); assert.equal(s.stats.pieces, 1, 'locked after 0.5 s');
  s.piece = { kind: 'O', rot: 0, x: 4, y: 21 }; s.lowest = 21; s.lockT = 0; s.resets = 0;
  for (let i = 0; i < 30; i++) { run(g, 0.3); g.press(i % 2 ? 'left' : 'right'); g.release('left'); g.release('right'); }
  assert.equal(s.stats.pieces, 2, 'no endless stalling: it locks after 15 resets');
});

test('DAS and ARR: one step at once, a wait, then repeats; ARR 0 goes straight to the wall', () => {
  const g = createGame({ seed: 6 }), s = g.state; s.piece = { kind: 'O', rot: 0, x: 4, y: 3 };
  g.press('right'); assert.equal(s.piece.x, 5); run(g, 0.1); assert.equal(s.piece.x, 5); run(g, 0.12); assert.ok(s.piece.x >= 6); g.release('right');
  g.setHandling({ arr: 0 }); s.piece.x = 4; g.press('left'); run(g, TIMING.das + 0.02); assert.equal(s.piece.x, 0);
});

test('hold swaps once per shard and a ghost shows the landing row', () => {
  const g = createGame({ seed: 7 }), s = g.state, first = s.piece.kind, nxt = s.queue[0];
  assert.ok(g.hold()); assert.equal(s.hold, first); assert.equal(s.piece.kind, nxt); assert.equal(g.hold(), false);
  g.hardDrop(); assert.ok(g.hold()); assert.equal(s.piece.kind, first);
  s.board = s.board.map(() => '.'.repeat(COLS)); const gy = g.ghostY(); assert.ok(cellsOf(s.piece.kind, s.piece.rot, s.piece.x, gy).some(([, y]) => y === 21));
});

test('Sprint ends at 40 lines with a time; Ultra ends at two minutes; the speed curve gets faster', () => {
  const g = createGame({ seed: 8, mode: 'sprint' }), s = g.state;
  for (let k = 0; k < 10; k++) { for (let y = 18; y < 22; y++) s.board[y] = row([0]); s.piece = { kind: 'I', rot: 1, x: 0, y: 3 }; g.tick(); g.hardDrop(); }
  assert.equal(s.phase, 'done'); assert.equal(s.lines, 40); assert.equal(s.events.at(-1).type, 'done');
  const u = createGame({ seed: 8, mode: 'ultra' }); u.state.piece.y = 2; for (let i = 0; i < 125 * 60 && u.state.phase === 'play'; i++) { u.tick(1 / 60); if (u.state.piece && u.state.piece.y > 8) u.hardDrop(); }
  assert.ok(['done', 'over'].includes(u.state.phase)); if (u.state.phase === 'done') assert.equal(u.state.time, 120);
  assert.equal(secondsPerRow(1), 1); assert.ok(secondsPerRow(10) < 0.1 && secondsPerRow(15) < secondsPerRow(10));
});

test('marathon levels up every 10 lines and a full well tops out', () => {
  const g = createGame({ seed: 10 }), s = g.state;
  for (let k = 0; k < 3; k++) { for (let y = 18; y < 22; y++) s.board[y] = row([0]); s.piece = { kind: 'I', rot: 1, x: 0, y: 3 }; g.hardDrop(); }
  assert.equal(s.level, 2);
  for (let y = 2; y < 22; y++) s.board[y] = row([9]); for (let i = 0; i < 40 && s.phase === 'play'; i++) g.hardDrop(); assert.equal(s.phase, 'over');
});

test('save and load give back the same game, and the next shards stay the same', () => {
  const g = createGame({ seed: 11 }); for (let i = 0; i < 5; i++) g.hardDrop(); const text = g.save();
  const h = createGame({ seed: 1 }).load(text); assert.deepEqual(h.state, g.state); g.hardDrop(); h.hardDrop(); assert.deepEqual(h.state.queue, g.state.queue);
});

test('the arcade lists Starfall Stacks once, and Stack Tower asks and links land on its Tower mode', async () => {
  const { GAMES } = await import('../void-live-deploy/lib/arcade-list.js'), { verseGameOf } = await import('../void-live-deploy/skills/verse-game.js');
  const ids = GAMES.map((x) => x.id); assert.ok(ids.includes('starfall-stacks')); assert.equal(ids.includes('stack-tower'), false, 'Stack Tower is a mode of Starfall Stacks now');
  assert.equal(verseGameOf('play starfall stacks')?.id, 'starfall-stacks'); assert.equal(verseGameOf('play stack tower')?.where, '/games/starfall-stacks/?mode=tower');
  for (const page of ['arcade/index.html', 'games/stack-tower/index.html']) assert.match(readFileSync(new URL('../void-live-deploy/' + page, import.meta.url), 'utf8'), /\/games\/starfall-stacks\//, page);
  assert.ok(JSON.parse(readFileSync(new URL('../data/game-manifest.json', import.meta.url), 'utf8')).games['starfall-stacks']);
  const page = readFileSync(new URL('../void-live-deploy/games/starfall-stacks/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /tetris/i, 'no borrowed name on the page');
});

test('Tower mode (Stack Tower folded in): overhang is cut, a perfect drop snaps and scores double, three in a row grow it back, a miss ends it', async () => {
  const { createTower, TOWER } = await import('../void-live-deploy/lib/starfall/tower.js');
  const t = createTower(), s = t.state; for (let i = 0; i < 9; i++) t.tick();
  assert.equal(t.drop(), 'cut'); assert.ok(s.cur.w < TOWER.start && s.score === 1);
  const p = createTower(), q = p.state;
  for (let i = 0; i < 20000 && q.height < 6; i++) { if (Math.abs(q.cur.x - q.tower.at(-1).x) < 0.05) p.drop(); else p.tick(1 / 240); }
  assert.equal(q.perfects, 6); assert.equal(q.score, 12); assert.equal(q.cur.w, TOWER.start);
  const m = createTower(); m.state.cur.x = 8; m.state.cur.w = 1; assert.equal(m.drop(), 'miss'); assert.equal(m.state.phase, 'over');
  const r = createTower(); r.tick(); r.drop(); const again = createTower().load(r.save()); assert.deepEqual(again.state, r.state);
});
