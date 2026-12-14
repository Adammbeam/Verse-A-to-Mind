import test from 'node:test';
import assert from 'node:assert/strict';
import { mark, hardBreak, createWord, createCode, createLantern, feedback, shareText, dayKey, hashStr } from '../void-live-deploy/lib/starcode/engine.js';
import { ANSWERS, GUESSES, HANG } from '../void-live-deploy/lib/starcode/words.js';

test('word lists: sizes, shape, no overlap, no rude words, every list word is lower-case letters', () => {
  assert.equal(ANSWERS.length, 2000); assert.ok(GUESSES.length > 6000); assert.ok(HANG.length === 4000);
  assert.ok(ANSWERS.every((w) => /^[a-z]{5}$/.test(w)) && GUESSES.every((w) => /^[a-z]{5}$/.test(w)) && HANG.every((w) => /^[a-z]{5,10}$/.test(w)));
  const a = new Set(ANSWERS); assert.ok(GUESSES.every((w) => !a.has(w)));
  for (const bad of ['shit', 'bitch', 'whore', 'nigga', 'rapes', 'penis', 'pussy', 'dildo']) assert.ok(!a.has(bad) && !HANG.includes(bad));
});

test('mark: two passes, so repeated letters are counted once per copy', () => {
  assert.equal(mark('crane', 'crane'), 'ggggg'); assert.equal(mark('speed', 'abide'), 'xxyxy'); assert.equal(mark('eerie', 'there'), 'yxyxg');
  assert.equal(mark('llama', 'hello'), 'yyxxx'); assert.equal(mark('allee', 'eagle'), 'yyxyg');
  assert.equal(mark('aaaaa', 'abcde'), 'gxxxx'); assert.equal(mark('bbbbb', 'abcde'), 'xgxxx');
});

test('hard mode: greens stay put and yellows must come back', () => {
  assert.equal(hardBreak('crate', ['crane'], ['gggxg']), null);
  assert.match(hardBreak('trace', ['crane'], ['gggxg']), /Letter 1 must be C/);
  assert.match(hardBreak('crypt', ['crane'], ['gggxx']), /Letter 3 must be A/);
  assert.match(hardBreak('plumb', ['crane'], ['xxyxx']), /contain A/);
});

test('word game: one board, six tries, win and loss, list check, keyboard marks, coach, spoiler-free share', () => {
  const g = createWord({ answers: ['apple', 'crane', 'mango'], guesses: ['brick'], seed: 3 }), s = g.state;
    assert.equal(s.phase, 'play'); assert.equal(g.secret(), null);
  for (const ch of 'zzzzz') g.type(ch); assert.deepEqual(g.enter(), { ok: false, reason: 'Not in the word list' }); for (let i = 0; i < 5; i++) g.back(); g.type('1'); assert.equal(s.cur, '');
  for (const ch of 'abc') g.type(ch); assert.equal(g.enter().reason, 'Not enough letters');
  g.back(); g.back(); g.back(); for (const ch of 'brick') g.type(ch); const r = g.enter(); assert.ok(r.ok); assert.equal(s.rows.length, 1);
  for (const w of ['apple', 'crane', 'mango', 'apple', 'crane']) { if (s.phase !== 'play') break; for (const ch of w) g.type(ch); g.enter(); }
  assert.ok(s.phase === 'won' || s.phase === 'lost'); assert.ok(Array.isArray(g.secret()));
  if (s.won) assert.ok(s.score >= 2 && s.score <= 6);
  const txt = shareText(s, '2026-12-14'); assert.ok(!/[a-z]{5}/.test(txt.replace('Starcode', '').replace('Trickster', '')), 'no letters leak: ' + txt);
});

test('word game: a full run with the coach, the same seed gives the same secret, save and load carry on', () => {
  const play = (seed) => { const g = createWord({ answers: ANSWERS, guesses: GUESSES, seed }), s = g.state; const saved = []; while (s.phase === 'play') { const c = g.coach(); const w = s.rows.length === 0 ? c.word : c.word; for (const ch of w) g.type(ch); const r = g.enter(); assert.ok(r.ok, r.reason + ' ' + w); if (s.rows.length === 2) saved.push(g.save()); } return { s, g, saved }; };
  const a = play(11), b = play(11); assert.deepEqual(a.s.rows, b.s.rows); assert.ok(a.s.won && a.s.score <= 6, 'coach solves in six: ' + a.s.rows.join());
  const h = createWord({ answers: ANSWERS, guesses: GUESSES, seed: 11 }); h.load(a.saved[0] || h.save()); for (const ch of h.coach().word) h.type(ch); assert.ok(h.enter().ok);
  assert.throws(() => createWord({ answers: ANSWERS, guesses: GUESSES, seed: 1, boards: 2 }).load(a.saved[0]), /not a Starcode/);
});

test('word game: two and four boards share every guess, solve independently, and have more tries', () => {
  const g = createWord({ answers: ANSWERS, guesses: GUESSES, seed: 5, boards: 4 }), s = g.state; assert.equal(s.tries, 9); assert.equal(s.solved.length, 4);
  const sec = JSON.parse(g.save()).secret; assert.equal(new Set(sec).size, 4);
  for (const w of sec) { for (const ch of w) g.type(ch); assert.ok(g.enter().ok); } assert.equal(s.phase, 'won'); assert.equal(s.score, 4); assert.deepEqual(s.solved, [0, 1, 2, 3]);
  assert.equal(createWord({ answers: ANSWERS, guesses: GUESSES, seed: 5, boards: 2 }).state.tries, 7);
});

test('hard mode in a game refuses a guess that drops a green', () => {
  const g = createWord({ answers: ['crane'], guesses: ['crate', 'slate', 'trace'], seed: 1, hard: true }), s = g.state;
  for (const ch of 'crate') g.type(ch); assert.ok(g.enter().ok); for (const ch of 'slate') g.type(ch); const r = g.enter(); assert.equal(r.ok, false); assert.match(r.reason, /Letter 1 must be C/);
});

test('Trickster: the answer is not fixed, each guess keeps the biggest group, it never says all-green early, and it ends', () => {
  const g = createWord({ answers: ANSWERS, guesses: GUESSES, seed: 2, trick: true }), s = g.state; assert.equal(s.tries, null);
  let left = s.left[0]; assert.equal(left, 2000);
  while (s.phase === 'play' && s.rows.length < 40) { const c = g.coach(); for (const ch of c.word) g.type(ch); assert.ok(g.enter().ok); assert.ok(s.left[0] <= left); left = s.left[0]; }
  assert.equal(s.phase, 'won'); assert.ok(s.score >= 4 && s.score < 15, 'trickster score ' + s.score); assert.ok(s.pats.slice(0, -1).every((p) => p[0] !== 'ggggg'));
});

test('Code: feedback counts, fixed seed, the coach never takes more than six guesses on colours, digits work without repeats', () => {
  assert.deepEqual(feedback([1, 1, 2, 2], [1, 2, 1, 2]), [2, 2]); assert.deepEqual(feedback([0, 0, 0, 0], [0, 1, 2, 3]), [1, 0]); assert.deepEqual(feedback([1, 2, 3, 4], [4, 3, 2, 1]), [0, 4]);
  const run = (seed, kind) => { const g = createCode({ kind, seed }), s = g.state; while (s.phase === 'play') { const c = g.coach(); assert.ok(g.guess(c.code).ok); } return s; };
  let worst = 0, sum = 0; const N = 12; for (let i = 1; i <= N; i++) { const s = run(i * 7919, 'colors'); assert.ok(s.won, 'seed ' + i); worst = Math.max(worst, s.score); sum += s.score; }
  assert.ok(worst <= 6, 'worst ' + worst); assert.ok(sum / N < 5, 'average ' + sum / N);
  const d = run(99, 'digits'); assert.ok(d.won && d.score <= 8); const g2 = createCode({ kind: 'digits', seed: 1 }); assert.equal(g2.guess([1, 1, 2, 3]).reason, 'Each digit once'); assert.equal(g2.guess([1, 2]).reason, 'Fill every slot');
});

test('Code: save and load, and the secret stays hidden until the round ends', () => {
  const g = createCode({ seed: 4 }); assert.equal(g.secret(), null); g.guess([0, 1, 2, 3]); const t = g.save(); const h = createCode({ seed: 4 }); h.load(t); assert.deepEqual(h.state.rows, [[0, 1, 2, 3]]); assert.equal(h.state.left, g.state.left);
  assert.throws(() => createCode({ kind: 'digits' }).load(t), /not a Starcode/);
});

test('Lantern: letters light the word, misses dim lanterns, the coach wins most rounds, save and load', () => {
  let won = 0, total = 0, miss = 0; for (let i = 1; i <= 60; i++) { const g = createLantern({ words: HANG, seed: i * 31 }), s = g.state; while (s.phase === 'play') { const c = g.coach(); g.guess(c.letter || 'e'); } total++; if (s.won) { won++; miss += s.misses.length; } }
  assert.ok(won / total > 0.8, 'coach wins ' + won + '/' + total);
  const g = createLantern({ words: HANG, seed: 3 }), s = g.state; assert.equal(s.left, 7); assert.equal(g.guess('1').ok, false); const first = g.coach().letter; g.guess(first); assert.equal(g.guess(first).ok, false);
  const t = g.save(); const h = createLantern({ words: HANG, seed: 3 }); h.load(t); assert.deepEqual(h.state.tried, s.tried); assert.equal(g.secret(), null);
});

test('dayKey and hashStr give the same daily seed to everyone', () => { assert.equal(dayKey(new Date(2026, 11, 14)), '2026-12-14'); assert.equal(hashStr('word:2026-12-14'), hashStr('word:2026-12-14')); assert.notEqual(hashStr('word:2026-12-14'), hashStr('word:2026-12-15')); });
