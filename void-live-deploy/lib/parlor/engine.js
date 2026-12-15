
// Verse Puzzle Parlor rules: Quiz, Math, Words (hangman garden), Code (crack the colour code), Catch (catch falling tiles and line them up), Memory (pairs),
// Mix (a round of each) and Daily (seeded by the date). Pure and seeded: no DOM.
import { rng } from '../game-kit.js';
import { QUIZ, WORDS, CATS, mathQ } from './content.js';
import { startSlide, setSlideN, slideTap, startGems, gemsTap, startCube, cubeMove } from './more.js';
export const W = 480, H = 640;
export const MODES = { mix: { label: 'Mix' }, quiz: { label: 'Quiz' }, math: { label: 'Math' }, words: { label: 'Words' }, code: { label: 'Code' }, catch: { label: 'Catch' }, memory: { label: 'Memory' }, daily: { label: 'Daily' } };
export const ROUND = ['quiz', 'math', 'words', 'code', 'catch', 'memory', 'slide', 'gems', 'cube'];
Object.assign(MODES, { slide: { label: 'Slide' }, gems: { label: 'Gems' }, cube: { label: 'Cube' } });
export const CODE_COLORS = ['#ff5a6e', '#ffb02e', '#ffe14d', '#5fd35a', '#4fc3ff', '#b57bff'];
export function dailySeed(d = new Date()) { return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); }
const shuffle = (R, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function createParlor({ mode = 'mix', seed = 1 } = {}) {
  const R = rng(seed), order = shuffle(R, QUIZ.map((_, i) => i)), used = new Set();
  const s = { mode, game: '', phase: 'play', score: 0, round: 0, rounds: mode === 'mix' || mode === 'daily' ? ROUND.length : 1, lives: 3, level: 1, t: 0, events: [], streak: 0, stats: { right: 0, wrong: 0 } };
  const ev = (type, more = {}) => { s.events.push({ type, ...more }); if (s.events.length > 60) s.events.shift(); };
  const add = (n) => { s.score += n; };
  let qi = 0;

  // ---- question modes (quiz, math)
  function nextQ() { const q = s.q = {}; s.time = Math.max(6, 14 - s.level); s.timeMax = s.time; s.picked = -1; s.reveal = 0;
    if (s.game === 'math') { const m = mathQ(R, s.level); q.text = m.text; q.opts = m.opts; q.answer = m.answer; }
    else { const row = QUIZ[order[qi++ % order.length]], ans = row[1], opts = shuffle(R, row.slice(1)); q.text = row[0]; q.opts = opts; q.answer = opts.indexOf(ans); }
    q.n = (s.qn = (s.qn || 0) + 1); }
  function answer(i) { if (s.picked >= 0 || s.phase !== 'play') return; const q = s.q; s.picked = i; s.reveal = 1.1;
    if (i === q.answer) { s.streak++; const bonus = Math.round(s.time * 5) + Math.min(50, s.streak * 10); add(100 + bonus); s.stats.right++; ev('right', { i, bonus }); }
    else { s.streak = 0; s.stats.wrong++; s.lives--; ev('wrong', { i, answer: q.answer }); } }
  // ---- words
  function nextWord() { const pool = s.level >= 3 ? WORDS : s.level === 2 ? CATS.things.concat(CATS.nature) : CATS.animals.concat(CATS.nature); let w; do { w = pool[Math.floor(R() * pool.length)]; } while (used.has(w) && used.size < pool.length); used.add(w);
    s.word = w; s.guessed = []; s.misses = 0; s.maxMiss = 6; s.hint = pool === WORDS ? '' : pool === CATS.things.concat(CATS.nature) ? 'things' : 'animals and nature'; s.reveal = 0; s.solved = false; }
  function guess(ch) { ch = String(ch).toUpperCase(); if (s.phase !== 'play' || s.reveal > 0 || !/^[A-Z]$/.test(ch) || s.guessed.includes(ch)) return; s.guessed.push(ch);
    if (s.word.includes(ch)) { ev('letter', { ch }); if ([...s.word].every((c) => s.guessed.includes(c))) { s.solved = true; s.reveal = 1.6; const pts = 150 + (s.maxMiss - s.misses) * 25; add(pts); s.stats.right++; ev('solved', { pts }); } }
    else { s.misses++; ev('miss', { ch }); if (s.misses >= s.maxMiss) { s.reveal = 1.8; s.lives--; s.stats.wrong++; ev('lostword'); } } }
  // ---- code
  function nextCode() { const n = s.level >= 3 ? 5 : 4, colors = s.level >= 2 ? 6 : 5; s.code = { n, colors, secret: Array.from({ length: n }, () => Math.floor(R() * colors)), guess: [], rows: [], max: 8 }; s.reveal = 0; }
  function codeTap(c) { const k = s.code; if (s.phase !== 'play' || s.reveal > 0) return; if (c === 'del') { k.guess.pop(); return; } if (k.guess.length < k.n) { k.guess.push(c); ev('peg'); } }
  function codeCheck() { const k = s.code; if (s.phase !== 'play' || s.reveal > 0 || k.guess.length < k.n) return; let exact = 0; const a = {}, b = {};
    k.guess.forEach((g, i) => { if (g === k.secret[i]) exact++; else { a[g] = (a[g] || 0) + 1; b[k.secret[i]] = (b[k.secret[i]] || 0) + 1; } });
    let near = 0; for (const c of Object.keys(a)) near += Math.min(a[c], b[c] || 0); k.rows.push({ guess: [...k.guess], exact, near }); k.guess = [];
    if (exact === k.n) { const pts = 200 + (k.max - k.rows.length) * 40; add(pts); s.reveal = 1.8; s.stats.right++; ev('cracked', { pts }); }
    else if (k.rows.length >= k.max) { s.reveal = 2; s.lives--; s.stats.wrong++; ev('uncracked'); } else ev('checked', { exact, near }); }
  // ---- catch (Klax style)
  function nextCatch() { const c = s.cat = { lanes: 5, drop: [[], [], [], [], []], tiles: [], paddle: 2, held: [], spawn: 1, goal: 3 + s.level, lines: 0, speed: 70 + s.level * 14, over: false }; s.reveal = 0; }
  function clearLines(c) { const D = c.drop, n = 5, at = (x, y) => (D[x] && D[x][y] !== undefined ? D[x][y] : -1), mark = new Set();
    const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]; for (let x = 0; x < n; x++) for (let y = 0; y < 5; y++) { const v = at(x, y); if (v < 0) continue; for (const [dx, dy] of dirs) { let k = 1; while (at(x + dx * k, y + dy * k) === v) k++; if (k >= 3) for (let j = 0; j < k; j++) mark.add((x + dx * j) + ',' + (y + dy * j)); } }
    if (!mark.size) return 0; for (let x = 0; x < n; x++) D[x] = D[x].filter((_, y) => !mark.has(x + ',' + y)); return mark.size; }
  function dropTile(c) { if (!c.held.length) return; const x = c.paddle, v = c.held.shift(); if (c.drop[x].length >= 5) { c.over = true; s.lives--; ev('full'); s.reveal = 1.8; return; } c.drop[x].push(v); ev('drop', { x });
    let total = 0, got; while ((got = clearLines(c)) > 0) { total += got; const pts = got * 50 + (total > got ? 100 : 0); add(pts); c.lines++; ev('line', { n: got, pts }); if (c.lines >= c.goal) { s.reveal = 1.8; ev('catchdone'); break; } } }
  function tickCatch(dt) { const c = s.cat; if (s.reveal > 0) return; c.spawn -= dt; if (c.spawn <= 0) { c.spawn = Math.max(0.7, 1.8 - s.level * 0.15) + R() * 0.6; c.tiles.push({ x: Math.floor(R() * c.lanes), y: -20, v: Math.floor(R() * (s.level >= 2 ? 5 : 4)) }); }
    for (const t of c.tiles) t.y += c.speed * dt;
    for (const t of c.tiles) if (!t.gone && t.y >= 372) { if (t.x === c.paddle && c.held.length < 3) { t.gone = true; c.held.push(t.v); ev('catch'); } else if (t.y > 410) { t.gone = true; s.lives--; ev('missed'); if (s.lives <= 0) { s.reveal = 1.8; } } }
    c.tiles = c.tiles.filter((t) => !t.gone); }
  // ---- memory
  function nextMemory() { const pairs = Math.min(12, 6 + s.level * 2), icons = shuffle(R, [...Array(16).keys()]).slice(0, pairs), cards = shuffle(R, icons.concat(icons)).map((v) => ({ v, up: false, done: false }));
    s.mem = { cards, cols: pairs > 8 ? 6 : 4, open: [], lock: 0, moves: 0, pairs, found: 0, time: 60 + pairs * 6 }; s.reveal = 0; }
  function flip(i) { const m = s.mem; if (s.phase !== 'play' || s.reveal > 0 || m.lock > 0) return; const c = m.cards[i]; if (!c || c.up || c.done) return; c.up = true; m.open.push(i); ev('flip');
    if (m.open.length === 2) { m.moves++; const [a, b] = m.open; if (m.cards[a].v === m.cards[b].v) { m.cards[a].done = m.cards[b].done = true; m.open = []; m.found++; add(60); ev('match'); if (m.found === m.pairs) { const pts = 200 + Math.max(0, m.pairs * 3 - m.moves) * 20 + Math.round(m.time) * 2; add(pts); s.reveal = 1.8; ev('memdone', { pts }); } } else { m.lock = 0.8; ev('nomatch'); } } }

  function startRound() { s.game = s.rounds === 1 ? mode : ROUND[s.round % ROUND.length]; s.qn = 0; s.level = 1 + Math.floor(s.round / 2); s.phase = 'play';
    if (s.game === 'quiz' || s.game === 'math') nextQ(); else if (s.game === 'words') nextWord(); else if (s.game === 'code') nextCode(); else if (s.game === 'catch') nextCatch(); else if (s.game === 'memory') nextMemory(); else if (s.game === 'slide') startSlide(s, R); else if (s.game === 'gems') startGems(s, R); else startCube(s, R); ev('round', { game: s.game }); }
  function endRound() { s.round++; if (s.lives <= 0 || s.round >= s.rounds) { s.phase = 'over'; ev('over'); } else startRound(); }
  function tick(dt) { dt = Math.min(dt, 0.05); s.t += dt; if (s.phase !== 'play') return;
    const done = () => { if (s.lives <= 0) { s.phase = 'over'; ev('over'); } };
    if (s.reveal > 0) { s.reveal -= dt; if (s.reveal <= 0) { s.reveal = 0;
        if (s.lives <= 0) { s.phase = 'over'; ev('over'); return; }
        if (s.game === 'quiz' || s.game === 'math') { if (s.qn >= 6) endRound(); else nextQ(); }
        else if (s.game === 'words') { s.wordsDone = (s.wordsDone || 0) + 1; if (s.wordsDone % 3 === 0) endRound(); else nextWord(); }
        else endRound(); } return; }
    if (s.game === 'quiz' || s.game === 'math') { s.time -= dt; if (s.time <= 0) { s.picked = -2; s.reveal = 1.1; s.streak = 0; s.lives--; s.stats.wrong++; ev('timeout', { answer: s.q.answer }); } }
    else if (s.game === 'catch') tickCatch(dt);
    else if (s.game === 'memory') { const m = s.mem; if (m.lock > 0) { m.lock -= dt; if (m.lock <= 0) { for (const i of m.open) m.cards[i].up = false; m.open = []; } } m.time -= dt; if (m.time <= 0) { s.lives--; s.reveal = 1.6; ev('memtime'); } }
    done(); }
  startRound();
  const api = { state: s, tick, setSlideN: (n) => { if (s.game === 'slide') { setSlideN(s, R, n); ev('slidesize', { n }); } }, slideTap: (i) => { if (s.game === 'slide' && s.phase === 'play' && !(s.reveal > 0)) slideTap(s, i, add, ev); }, gemsTap: (i) => { if (s.game === 'gems' && s.phase === 'play' && !(s.reveal > 0)) gemsTap(s, i, add, ev); }, cubeMove: (f, t = 1) => { if (s.game === 'cube' && s.phase === 'play' && !(s.reveal > 0)) cubeMove(s, f, t, add, ev); }, answer, guess, codeTap, codeCheck, flip, drop: () => { if (s.game === 'catch' && s.phase === 'play') dropTile(s.cat); },
    move: (d) => { if (s.game === 'catch') s.cat.paddle = Math.max(0, Math.min(4, s.cat.paddle + d)); }, moveTo: (x) => { if (s.game === 'catch') s.cat.paddle = Math.max(0, Math.min(4, x)); },
    toss: () => { const c = s.cat; if (s.game === 'catch' && c.held.length > 1) { c.held.push(c.held.shift()); ev('toss'); } } };
  return api;
}

