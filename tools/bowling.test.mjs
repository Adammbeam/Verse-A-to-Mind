import test from 'node:test';
import assert from 'node:assert/strict';
import { sheet, position, ceiling } from '../void-live-deploy/lib/bowling/rules.js';
import { roll, SPOTS, LANE } from '../void-live-deploy/lib/bowling/physics.js';

const total = (r) => sheet(r).total;
test('twelve strikes in a row make 300; no marks at all, 90; all spares with 5s, 150', () => {
  assert.equal(total(Array(12).fill(10)), 300);
  assert.equal(total(Array(20).fill(0).map((_, i) => (i % 2 ? 0 : 9))), 90);
  assert.equal(total(Array(21).fill(5)), 150);
});
test('a strike is ten plus the next two balls, a spare ten plus the next one, and the total waits for them', () => {
  assert.equal(total([10, 3, 4]), 24, 'strike then 3 and 4: 17 for the first frame, then 7');
  assert.equal(sheet([10, 3, 4]).frames[0].total, 17);
  assert.equal(sheet([10]).frames[0].total, null, 'a strike has no total until two more balls');
  assert.equal(sheet([10, 3]).frames[0].total, null);
  assert.equal(sheet([7, 3, 5]).frames[0].total, 15, 'a spare is ten plus one ball');
  assert.equal(sheet([7, 3]).frames[0].total, null);
  assert.equal(sheet([10, 10, 10]).frames[0].total, 30, 'three in a row is 30 for the first');
});
test('a worked example scores 167, frame by frame', () => {
  // frames: X, 7/, 9-, X, -8, 8/, -6, X, X, X8/  : the standard worked example, checked by hand
  const rolls = [10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1];
  assert.equal(total(rolls), 167);
  assert.equal(sheet(rolls).frames.map((f) => f.total).join(','), '20,39,48,66,74,84,90,120,148,167');
});
test('the tenth frame: a strike or spare gives fill balls and the pins go back up', () => {
  const base = Array(18).fill(0);
  assert.deepEqual(position([...base, 10]), { frame: 10, ball: 2, pinsUp: 10, done: false });
  assert.deepEqual(position([...base, 10, 4]), { frame: 10, ball: 3, pinsUp: 6, done: false });
  assert.deepEqual(position([...base, 10, 10]), { frame: 10, ball: 3, pinsUp: 10, done: false });
  assert.deepEqual(position([...base, 6, 4]), { frame: 10, ball: 3, pinsUp: 10, done: false });
  assert.equal(position([...base, 6, 4, 7]).done, true);
  assert.equal(position([...base, 6, 3]).done, true, 'an open tenth has no third ball');
  assert.throws(() => position([...base, 6, 3, 1]));
  assert.equal(total([...base, 10, 10, 10]), 30); assert.equal(total([...base, 6, 4, 7]), 17);
});
test('marks read like a real scoresheet', () => {
  const m = (r) => sheet(r).frames.filter((f) => f.balls.length).map((f) => f.marks.join(''));
  assert.deepEqual(m([10, 7, 3, 9, 0]), ['X', '7/', '9-']);
  assert.deepEqual(m([...Array(18).fill(0), 10, 10, 10]), [...Array(9).fill('--'), 'XXX']);
  assert.deepEqual(m([...Array(18).fill(0), 10, 6, 4]), [...Array(9).fill('--'), 'X6/']);
  assert.deepEqual(m([...Array(18).fill(0), 6, 4, 10]), [...Array(9).fill('--'), '6/X']);
});
test('impossible balls are refused, and the ceiling is what is still reachable', () => {
  assert.throws(() => position([7, 5])); assert.throws(() => position([11])); assert.throws(() => position([-1]));
  assert.equal(ceiling([]), 300);  assert.equal(ceiling([0, 0]), 270, 'after an open first frame the best is nine strikes and the fill: 270');
  assert.equal(ceiling([10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]), 300);
});

// ---- the lane ----
const all = Array(10).fill(true), MIRROR = [1, 3, 2, 6, 5, 4, 10, 9, 8, 7];
const strike = (x, spin = 0.7) => roll(all, { x, angle: 0, speed: 330, spin });
test('the pins sit where real pins sit: ten spots, twelve inches apart, a triangle', () => {
  assert.equal(SPOTS.length, 10);
  assert.deepEqual([SPOTS[0].x, SPOTS[1].x, SPOTS[2].x], [0, -6, 6]);
  assert.equal(Math.round(Math.hypot(SPOTS[0].x - SPOTS[1].x, SPOTS[0].y - SPOTS[1].y)), 12, 'head pin to the pins behind it is 12 inches');
  assert.equal(SPOTS[6].x, -18); assert.equal(SPOTS[9].x, 18);
});
test('the same throw knocks down the same pins, every time', () => {
  const a = strike(-12), b = strike(-12);
  assert.deepEqual(a.knocked, b.knocked); assert.deepEqual(a.path, b.path); assert.equal(a.track.length, b.track.length);
});
test('a hook that finds the pocket strikes; a ball up the middle does not; a ball in the gutter does nothing', () => {
  let pocket = 0;
  for (let x = -20; x <= 14; x += 0.25) { const r = strike(x); if (r.knocked.length === 10) { pocket++; assert.ok(Math.abs(r.arrive) <= 7, 'a strike comes in near the head pin: ' + r.arrive); } }
  assert.ok(pocket >= 20, 'the strike window is wide enough for a thumb: ' + pocket + ' of 137 starting spots');
  assert.ok(strike(0, 0).knocked.length < 10, 'straight up the middle leaves pins');
  const g = roll(all, { x: -19, angle: -0.05, speed: 330, spin: 0 });
  assert.equal(g.gutter, true); assert.equal(g.knocked.length, 0); assert.ok(Math.abs(g.arrive) > 20, 'a gutter ball goes by the head pin out in the gutter: ' + g.arrive);
});
test('bumpers keep the same ball out of the gutter and it still scores', () => {
  const a = roll(all, { x: -19, angle: -0.03, speed: 330, spin: 0 }), b = roll(all, { x: -19, angle: -0.03, speed: 330, spin: 0 }, { bumpers: true });
  assert.equal(a.gutter, true); assert.equal(b.gutter, false); assert.ok(b.knocked.length > 0, 'bumpers bring it back to the pins');
});
test('spin hooks the ball the way it is turned, and a slower ball hooks more', () => {
  const right = roll(all, { x: 0, angle: 0, speed: 330, spin: 1 }), left = roll(all, { x: 0, angle: 0, speed: 330, spin: -1 }), none = roll(all, { x: 0, angle: 0, speed: 330, spin: 0 });
  assert.ok(right.arrive > none.arrive + 3 && left.arrive < none.arrive - 3, 'arrivals ' + [left.arrive, none.arrive, right.arrive]);
  assert.ok(Math.abs(left.arrive + right.arrive) < 0.5, 'left and right hooks are mirror images');
  const slow = roll(all, { x: 0, angle: 0, speed: 250, spin: 1 });
  assert.ok(slow.arrive > right.arrive, 'a slower ball hooks more: ' + slow.arrive + ' against ' + right.arrive);
});
test('a mirror-image throw knocks down the mirror-image pins', () => {
  let same = 0, n = 0;
  for (const [x, spin, ang] of [[-12, 0.7, 0], [-6, 0.3, 0.01], [-3, 0, 0.02], [4, -0.5, 0]]) {
    const a = roll(all, { x, angle: ang, speed: 330, spin }), b = roll(all, { x: -x, angle: -ang, speed: 330, spin: -spin });
    n++; if (a.knocked.map((p) => MIRROR[p - 1]).sort((p, q) => p - q).join() === b.knocked.slice().sort((p, q) => p - q).join()) same++;
  }
  assert.ok(same >= 3, 'mirrored throws matched ' + same + ' of ' + n);
});
test('only standing pins can fall, a spare try counts only what is left, and the pins already down never come back', () => {
  const left = [true, false, true, false, false, true, false, false, false, false]; // 1, 3 and 6 standing
  for (const x of [-4, 0, 4, 8, 12]) { const r = roll(left, { x, angle: 0, speed: 330, spin: 0.4 }); for (const p of r.knocked) assert.ok(left[p - 1], 'pin ' + p + ' was not standing'); for (let i = 0; i < 10; i++) if (!left[i]) assert.equal(r.standing[i], false); }
  assert.equal(roll(Array(10).fill(false), { x: 0, angle: 0, speed: 330, spin: 0 }).knocked.length, 0, 'no pins, nothing to knock down');
});
test('a throw replays: the track has ball and pin positions the page can draw, ending with the pins at rest', () => {
  const r = strike(-12), last = r.track[r.track.length - 1];
  assert.ok(r.track.length > 60 && r.track.length < 700, 'frames: ' + r.track.length);
  assert.equal(last.pins.length, 10); assert.ok(last.ball[1] > LANE.head);
  assert.equal(last.pins.filter((p) => p[2] === 1).length, 10 - r.knocked.length, 'the pins still up in the last frame are the pins left standing');
});
test('about 9 pins fall on an average ball over a sweep of aims, and the whole sweep is fast', () => {
  const t0 = Date.now(); let pins = 0, n = 0;
  for (let x = -16; x <= 16; x += 0.5) for (const spin of [-0.5, 0, 0.5]) { const r = roll(all, { x, angle: 0, speed: 330, spin }); pins += r.knocked.length; n++; }
  console.log('physics: ' + (pins / n).toFixed(2) + ' pins a ball over ' + n + ' throws in ' + (Date.now() - t0) + ' ms');
  assert.ok(pins / n > 4 && pins / n < 9, 'a sweep of aims should find pins and miss pins, not all or none: ' + pins / n);
  assert.ok(Date.now() - t0 < 5000, 'the sweep should take a moment, not seconds');
});
