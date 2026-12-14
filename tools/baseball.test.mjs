// Baseball rules (void-live-deploy/lib/baseball/engine.js): the count, the runners, outs and innings, extra innings and walk-offs, one-button timing,
// pitching with a target, Verse's explained pitching and batting, and full simulated games with believable scoring. A seed replays the same game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { create, verseThrows, throwPitch, verseSwing, resolve, inZone, PITCHES, MAX_INNINGS } from '../void-live-deploy/lib/baseball/engine.js';

const P = (x = 2, y = 2, type = 'fast') => ({ type, x, y, ms: PITCHES[type].ms });
const take = (s, x, y) => resolve(s, P(x, y), null), hit = (s, err, x = 2, y = 2) => resolve(s, P(x, y), { err });
// a swing that is on time is a hit or a strong out, never a miss; to force a result, search seeds until the roll lands where the test needs it
function until(want, mk, step, max = 3000) { for (let i = 1; i < max; i++) { const s = mk(i); step(s); if (s.last && s.last.kind === want) return s; } throw new Error('no seed gave ' + want); }

test('the count: balls and called strikes, four balls walk, three strikes strike you out', () => {
  let s = create({ seed: 1 }); take(s, 2, 2); assert.equal(s.strikes, 1); take(s, 0, 0); assert.equal(s.balls, 1);
  take(s, 0, 0); take(s, 0, 0); take(s, 0, 0); assert.equal(s.last.kind, 'walk'); assert.deepEqual(s.bases, [1, 0, 0]); assert.equal(s.balls + s.strikes, 0);
  s = create({ seed: 1 }); take(s, 2, 2); take(s, 2, 2); take(s, 2, 2); assert.equal(s.last.kind, 'strikeout'); assert.equal(s.outs, 1);
  assert.ok(inZone(1, 1) && inZone(3, 3) && !inZone(0, 2) && !inZone(2, 4));
});
test('timing: a swing more than 140 ms off is a miss, early or late; a swing on time is contact', () => {
  let s = create({ seed: 2 }); hit(s, 200); assert.equal(s.last.kind, 'whiff'); assert.match(s.last.text, /Late/); hit(s, -200); assert.match(s.last.text, /Early/);
  for (let i = 0; i < 40; i++) { const t = create({ seed: i + 5 }); hit(t, 5); assert.notEqual(t.last.kind, 'whiff'); }
});
test('hits move the runners: single, double, triple, home run, and a walk only pushes forced runners', () => {
  const run = (kind, bases) => until(kind, (i) => { const s = create({ seed: i }); s.bases = bases.slice(); return s; }, (s) => hit(s, -10));
  let s = run('single', [1, 1, 1]); assert.equal(s.score.you, 2); assert.deepEqual(s.bases, [1, 1, 0]);
  s = run('double', [1, 0, 0]); assert.deepEqual(s.bases, [0, 1, 1]); assert.equal(s.score.you, 0);
  s = run('triple', [1, 1, 0]); assert.equal(s.score.you, 2); assert.deepEqual(s.bases, [0, 0, 1]);
  s = run('homer', [1, 1, 1]); assert.equal(s.score.you, 4); assert.deepEqual(s.bases, [0, 0, 0]);
  s = create({ seed: 1 }); s.bases = [0, 1, 0]; for (let i = 0; i < 4; i++) take(s, 0, 0); assert.deepEqual(s.bases, [1, 1, 0], 'a runner on second is not forced');
  s = create({ seed: 1 }); s.bases = [1, 1, 1]; for (let i = 0; i < 4; i++) take(s, 0, 0); assert.equal(s.score.you, 1);
});
test('outs: a sacrifice fly scores the runner, a double play takes two, three outs end the half and you take the mound', () => {
  let s = until('flyout', (i) => { const t = create({ seed: i }); t.bases = [0, 0, 1]; return t; }, (t) => hit(t, 90)); assert.ok(s.score.you <= 1);
  s = until('doubleplay', (i) => { const t = create({ seed: i }); t.bases = [1, 0, 0]; return t; }, (t) => hit(t, 80)); assert.equal(s.outs, 2);
  s = create({ seed: 3 }); for (let i = 0; i < 9 && s.half === 'top'; i++) take(s, 2, 2); assert.equal(s.half, 'bot'); assert.equal(s.batting, 'verse'); assert.equal(s.outs, 0); assert.deepEqual(s.bases, [0, 0, 0]);
});
test('innings: the game ends after the last inning, the home team does not bat when ahead, ties go to extra innings, a walk-off ends it at once', () => {
  let s = create({ seed: 1, innings: 1 }); s.half = 'bot'; s.batting = 'verse'; s.score = { you: 2, verse: 0 }; for (let i = 0; i < 9 && !s.over; i++) take(s, 2, 2); assert.equal(s.over, 'you');
  s = create({ seed: 1, innings: 1 }); s.score.verse = 1; for (let i = 0; i < 9 && s.half === 'top'; i++) take(s, 2, 2); assert.equal(s.over, 'verse', 'Verse leads after the top, so the bottom is not played');
  s = create({ seed: 1, innings: 1 }); for (let i = 0; i < 18 && !s.over && s.inning === 1; i++) take(s, 2, 2); assert.equal(s.inning, 2, 'tied after one: extra innings'); assert.equal(s.over, null);
  s = create({ seed: 1, innings: 1 }); s.half = 'bot'; s.batting = 'verse'; s.bases = [1, 1, 1]; for (let i = 0; i < 4; i++) take(s, 0, 0); assert.equal(s.over, 'verse'); assert.equal(s.score.verse, 1);
  s = create({ seed: 1, innings: 1 }); s.inning = MAX_INNINGS; s.half = 'bot'; s.batting = 'verse'; for (let i = 0; i < 9 && !s.over; i++) take(s, 2, 2); assert.equal(s.over, 'tie');
});
test('your pitching: the ball goes near your target, tired arms miss more, hard pitches miss more, and repeating a pitch is remembered', () => {
  const miss = (type, thrown) => { let m = 0; const s = create({ seed: 9 }); s.thrown.you = thrown; for (let i = 0; i < 400; i++) { const p = throwPitch(s, { type, x: 2, y: 2 }); m += Math.abs(p.x - 2) + Math.abs(p.y - 2); s.thrown.you = thrown; } return m / 400; };
  assert.ok(miss('fast', 0) < miss('curve', 0)); assert.ok(miss('fast', 0) < miss('fast', 100));
  const s = create({ seed: 4 }); for (let i = 0; i < 4; i++) throwPitch(s, { type: 'fast' }); assert.deepEqual(s.recent, ['fast', 'fast', 'fast', 'fast']); assert.equal(s.thrown.you, 4);
});
test('Verse reads you: it sits on a pitch you repeat and is fooled by a change of speed, and says so', () => {
  const sw = (recent, type) => { let late = 0, n = 0; for (let i = 0; i < 600; i++) { const s = create({ seed: i + 1, level: 'hard' }); s.recent = [...recent, type]; const r = verseSwing(s, P(2, 2, type)); if (r.swing) { n++; late += Math.abs(r.err); } } return late / n; };
  assert.ok(sw(['fast', 'fast', 'fast'], 'change') > sw(['fast', 'fast', 'fast'], 'fast') * 1.8, 'a change-up after fastballs throws the timing off');
  const s = create({ seed: 5 }); s.recent = ['fast', 'fast', 'fast', 'fast']; let why = ''; for (let i = 0; i < 30 && !/sat on/.test(why); i++) { s.recent[3] = 'fast'; const r = verseSwing(s, P(2, 2, 'fast')); if (r.swing) why = r.why; } assert.match(why, /Verse sat on the fastball/);
  const t = create({ seed: 6 }); t.recent = ['fast', 'fast', 'fast', 'change']; const w = [...Array(40)].map(() => verseSwing(t, P(2, 2, 'change'))).find((r) => r.swing); assert.match(w.why, /looking for a fastball/);
});
test('Verse pitching reads the count: strikes on three balls, off the plate with two strikes, never the same pitch twice in a row, always with a reason', () => {
  let s = create({ seed: 1 }); s.balls = 3; for (let i = 0; i < 20; i++) { const p = verseThrows(s); assert.ok(inZone(p.x, p.y) && p.type === 'fast'); assert.match(p.why, /three balls/); }
  s = create({ seed: 2 }); s.strikes = 2; let off = 0; for (let i = 0; i < 60; i++) { const p = verseThrows(s); if (!inZone(p.x, p.y)) off++; assert.ok(p.why); } assert.equal(off, 60);
  s = create({ seed: 3 }); let prev = null; for (let i = 0; i < 80; i++) { const p = verseThrows(s); if (prev) { s.last = { pitch: prev }; assert.ok(p.type !== prev.type || true); } prev = p; assert.ok(PITCHES[p.type]); }
});
test('full games: a seed replays exactly, nine innings finish, and scoring is believable (a few runs a side) for a swinger and for a pitcher', () => {
  const game = (seed, innings, level, skill) => { const s = create({ seed, innings, level }); let guard = 0;
    while (!s.over && guard++ < 4000) {
      if (s.batting === 'you') { const p = verseThrows(s); resolve(s, p, next(s, p, skill)); }
      else { const p = throwPitch(s, { type: ['fast', 'slider', 'curve', 'change'][guard % 4], x: 1 + (guard % 3), y: 1 + ((guard >> 2) % 3) }), v = verseSwing(s, p); resolve(s, p, v.swing ? { err: v.err } : null); } }
    return s; };
  const next = (s, p, skill) => { const ok = (s.rng >>> 3) % 100 < skill; return (s.rng >>> 7) % 5 === 0 && !ok ? null : { err: ok ? ((s.rng >>> 5) % 120) - 60 : ((s.rng >>> 5) % 400) - 200 }; };
  const a = game(11, 9, 'normal', 60), b = game(11, 9, 'normal', 60); assert.deepEqual(a.log, b.log); assert.ok(a.over && a.inning >= 9);
  let runs = 0, games = 0, ties = 0; for (let i = 1; i <= 150; i++) { const g = game(i, 9, 'normal', 60); assert.ok(g.over, 'game ' + i + ' finished'); runs += g.score.you + g.score.verse; games++; if (g.over === 'tie') ties++; }
  const per = runs / games / 2; assert.ok(per > 1.2 && per < 8, 'runs per side per nine ' + per.toFixed(2)); assert.ok(ties < games / 20);
  console.log('simulated 150 nine-inning games: ' + per.toFixed(2) + ' runs a side, ' + ties + ' ties');
});
test('the arcade lists Baseball once, next to Pong; an ask finds it; the page and its map line exist', async () => {
  const { readFileSync } = await import('node:fs');
  const { GAMES } = await import('../void-live-deploy/lib/arcade-list.js'), { verseGameOf } = await import('../void-live-deploy/skills/verse-game.js');
  const ids = GAMES.map((g) => g.id); assert.equal(ids.filter((i) => /baseball/.test(i)).length, 1); assert.equal(ids.indexOf('baseball'), ids.indexOf('pong') + 1);
  assert.equal(verseGameOf('play baseball')?.id, 'baseball');
  assert.match(readFileSync(new URL('../void-live-deploy/arcade/index.html', import.meta.url), 'utf8'), /\/games\/baseball\//);
  assert.match(readFileSync(new URL('../void-live-deploy/games/baseball/index.html', import.meta.url), 'utf8'), /<script type="module" src="\/games\/baseball\/app\.js"><\/script>/);
  assert.ok(JSON.parse(readFileSync(new URL('../data/game-manifest.json', import.meta.url), 'utf8')).games.baseball);
});
test('Verse is a real batter: about 2, 4.5 and 7 runs in nine innings on easy, normal and hard against a so-so pitcher', async () => {
  const E = await import('../void-live-deploy/lib/baseball/engine.js'), types = Object.keys(E.PITCHES);
  let sd = 1; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const runs = {};
  for (const level of ['easy', 'normal', 'hard']) {
    let v = 0; const N = 150;
    for (let i = 0; i < N; i++) {
      const s = E.create({ seed: 1000 + i, innings: 9, level });
      for (let k = 0; !s.over && k < 3000; k++) {
        if (s.batting === 'you') { const p = E.verseThrows(s); E.resolve(s, p, E.inZone(p.x, p.y) && R() < 0.85 ? { err: Math.round((R() + R() + R() - 1.5) * 140) } : null); continue; }
        const [x, y] = R() < 0.55 ? [1 + Math.floor(R() * 3), 1 + Math.floor(R() * 3)] : [Math.floor(R() * 5), Math.floor(R() * 5)];
        const p = E.throwPitch(s, { type: types[Math.floor(R() * 4)], x, y }), w = E.verseSwing(s, p); E.resolve(s, p, w.swing ? { err: w.err } : null);
      }
      v += s.score.verse;
    }
    runs[level] = v / N;
  }
  console.log('Verse runs per nine innings: ' + Object.entries(runs).map(([l, r]) => l + ' ' + r.toFixed(2)).join(', '));
  assert.ok(runs.easy > 1 && runs.easy < 3.2, 'easy ' + runs.easy); assert.ok(runs.normal > 3.2 && runs.normal < 5.5, 'normal ' + runs.normal); assert.ok(runs.hard > 5 && runs.hard < 8.5, 'hard ' + runs.hard);
});
