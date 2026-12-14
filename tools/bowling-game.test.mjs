import test from 'node:test';
import assert from 'node:assert/strict';
import { create, bowl, release, verseTurn, verseAim, leaveName, current, LEVELS, SWEET } from '../void-live-deploy/lib/bowling/game.js';
import { sheet, position } from '../void-live-deploy/lib/bowling/rules.js';

const POCKET = { x: -12, angle: 0, speed: 330, spin: 0.7 }; // a strike on an empty lane (the lane test finds this window)
const play = (s, guard = 80) => { while (!s.over && guard-- > 0) verseTurn(s); return s; };

test('a match is plain data, and a seed replays it ball for ball', () => {
  const run = () => play(create({ seed: 5, players: [{ name: 'A', level: 'club' }, { name: 'B', level: 'league' }] }));
  const a = run(), b = run();
  assert.deepEqual(a.players.map((p) => p.rolls), b.players.map((p) => p.rolls));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(a))), JSON.stringify(a));
  assert.equal(a.over, true); assert.ok(a.players.every((p) => position(p.rolls).done));
});
test('the rack comes back after a strike, a spare and a second ball; pins stay down after a first ball that leaves some', () => {
  const s = create({ seed: 1, players: [{ name: 'You' }] });
  bowl(s, POCKET);
  const left = current(s).rolls[0];
  if (left === 10) assert.ok(s.standing.every(Boolean), 'a strike racks ten new pins'); else { assert.equal(s.standing.filter(Boolean).length, 10 - left, 'the pins not hit stay up'); assert.equal(position(current(s).rolls).ball, 2); }
  for (let i = 0; i < 3 && position(current(s).rolls).frame === 1; i++) bowl(s, { x: 0, angle: 0, speed: 330, spin: 0 });
  assert.equal(position(current(s).rolls).frame, 2); assert.ok(s.standing.every(Boolean), 'the second frame starts with a full rack');
});
test('two bowlers take turns by frame, and the tenth frame keeps the same bowler for its fill balls', () => {
  const s = create({ seed: 2, players: [{ name: 'A', level: 'pro' }, { name: 'B', level: 'pro' }] });
  const order = [];
  while (!s.over && order.length < 80) { order.push(s.turn + ':' + position(current(s).rolls).frame); verseTurn(s); }
  assert.equal(s.over, true);
  const firsts = order.filter((o) => o.endsWith(':1')).map((o) => o[0]);
  assert.ok(firsts.length >= 2 && firsts.slice(0, 2).join('') === '01', 'A bowls frame 1, then B');
  const tenth = order.filter((o) => o.endsWith(':10'));
  assert.ok(/^(0)+(1)+$/.test(tenth.map((o) => o[0]).join('')), 'in the tenth each bowler throws all their balls together: ' + tenth.join(' '));
});
test('a game is scored by the sport: every finished game has a total between 0 and 300 and matches the sheet', () => {
  for (let seed = 1; seed <= 8; seed++) { const s = play(create({ seed, players: [{ name: 'V', level: 'pro' }] })); const t = sheet(s.players[0].rolls).total; assert.ok(t > 0 && t <= 300, 'total ' + t); assert.equal(sheet(s.players[0].rolls).frames.length, 10); }
});
test('the levels are in order: rookie under club under league under pro, over a dozen games each', () => {
  const avg = (lv) => { let t = 0; for (let g = 0; g < 12; g++) t += sheet(play(create({ seed: 300 + g, players: [{ name: 'V', level: lv }] })).players[0].rolls).total; return t / 12; };
  const a = Object.keys(LEVELS).map((lv) => [lv, avg(lv)]);
  console.log('bowler averages: ' + a.map(([l, v]) => l + ' ' + Math.round(v)).join(', '));
  for (let i = 1; i < a.length; i++) assert.ok(a[i][1] > a[i - 1][1] + 8, a[i][0] + ' should beat ' + a[i - 1][0] + ': ' + a.map((x) => Math.round(x[1])));
  assert.ok(a[0][1] > 60 && a[0][1] < 150 && a[3][1] > 190 && a[3][1] < 260, 'rookie and pro look like real bowlers');
});
test('Verse says what it sees and what it is trying, and it names the leave', () => {
  const s = create({ seed: 4, players: [{ name: 'V', level: 'league' }] });
  assert.match(verseAim(s).why, /^Full rack: starts (left|middle|right), (hooking (left|right)|straight), into the pocket$/);
  s.standing = [false, false, false, false, false, false, true, false, false, true];
  assert.equal(leaveName(s.standing), 'the 7-10 split'); assert.match(verseAim(s).why, /^Left the 7-10 split: starts .* to take /);
  assert.equal(leaveName([true, true, true, true, true, true, true, true, true, true]), 'a full rack'); assert.equal(leaveName(Array(10).fill(false).map((_, i) => i === 9)), 'the lone 10');
});
test('your release: the meter spot throws it clean, a rushed or late meter pushes it off line, and the spot you pick is where it starts', () => {
  const s = create({ seed: 9 });
  const clean = release(s, { x: -10, target: -6, spin: 0.5, power: SWEET }), off = release(create({ seed: 9 }), { x: -10, target: -6, spin: 0.5, power: 0.2 });
  assert.equal(clean.x, -10); assert.ok(clean.angle > 0 && clean.angle < 0.05, 'aimed right of where it starts: ' + clean.angle);
  assert.ok(off.x !== -10 && off.speed < clean.speed, 'a weak meter moves the start and slows the ball: ' + JSON.stringify(off));
  assert.deepEqual(release(create({ seed: 9 }), { x: 50, target: 99, spin: 5, power: 7 }).spin, 1, 'the spin is held to the dial');
});
test('a gutter ball, bumpers, and a thrown ball after the game is over', () => {
  const g = create({ seed: 3, players: [{ name: 'You' }] }); const r = bowl(g, { x: -19, angle: -0.05, speed: 330, spin: 0 }); assert.equal(r.said, 'Gutter ball.'); assert.equal(g.players[0].rolls[0], 0);
  const b = create({ seed: 3, bumpers: true, players: [{ name: 'You' }] }); assert.ok(bowl(b, { x: -19, angle: -0.05, speed: 330, spin: 0 }).result.knocked.length > 0);
  const s = play(create({ seed: 6, players: [{ name: 'V', level: 'pro' }] })); assert.equal(bowl(s, POCKET), null);
});
test('the arcade lists Bowling once, an ask finds it, and the page and its files are all there', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { GAMES } = await import('../void-live-deploy/lib/arcade-list.js'), { verseGameOf } = await import('../void-live-deploy/skills/verse-game.js');
  const ids = GAMES.map((g) => g.id); assert.equal(ids.filter((i) => /bowling/.test(i)).length, 1); assert.equal(verseGameOf('play bowling')?.id, 'bowling');
  const at = (p) => new URL('../' + p, import.meta.url);
  assert.match(readFileSync(at('void-live-deploy/arcade/index.html'), 'utf8'), /\/games\/bowling\//);
  assert.match(readFileSync(at('void-live-deploy/games/bowling/index.html'), 'utf8'), /<script type="module" src="\/games\/bowling\/app\.js"><\/script>/);
  for (const f of ['games/bowling/app.js', 'lib/bowling/game.js', 'lib/bowling/physics.js', 'lib/bowling/rules.js']) assert.ok(existsSync(at('void-live-deploy/' + f)), f);
  assert.ok(JSON.parse(readFileSync(at('data/game-manifest.json'), 'utf8')).games.bowling);
});
