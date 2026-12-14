// Starcode engine: the word-and-code family in one place. Word (one, two or four boards, hard mode, Trickster), Code (colours or digits), Lantern (letter rescue).
// Pure: no DOM, no clock; every game is seeded, so a daily seed gives everyone the same puzzle. Each game has a coach that says how many answers are still possible
// and what guess would split them best, in plain numbers. Rules checked against the public descriptions of Wordle (hard mode, two-pass colouring), Mastermind (Knuth's
// 1976 five-guess method) and Bulls and Cows; no code or text copied (see docs/research-starcode.md).
export function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

// ---------- Word ----------
// g = right letter, right place; y = in the word, wrong place; x = not in the word (or every copy already counted). Two passes, so repeated letters count correctly.
export function mark(guess, answer) {
  const n = guess.length, out = Array(n).fill('x'), left = {};
  for (let i = 0; i < n; i++) { if (guess[i] === answer[i]) out[i] = 'g'; else left[answer[i]] = (left[answer[i]] || 0) + 1; }
  for (let i = 0; i < n; i++) if (out[i] === 'x' && left[guess[i]] > 0) { out[i] = 'y'; left[guess[i]]--; }
  return out.join('');
}
// Hard mode: every green stays where it is and every yellow letter appears again. Returns a plain sentence when broken, else null.
export function hardBreak(guess, rows, patterns) {
  for (let r = 0; r < rows.length; r++) {
    const w = rows[r], p = patterns[r], need = {};
    for (let i = 0; i < w.length; i++) { if (p[i] === 'g') { if (guess[i] !== w[i]) return 'Letter ' + (i + 1) + ' must be ' + w[i].toUpperCase(); } if (p[i] !== 'x') need[w[i]] = (need[w[i]] || 0) + 1; }
    for (const ch of Object.keys(need)) if ([...guess].filter((c) => c === ch).length < need[ch]) return 'Guess must contain ' + ch.toUpperCase();
  }
  return null;
}
const fits = (word, rows, pats) => rows.every((g, i) => mark(g, word) === pats[i]);
const bestRank = { g: 3, y: 2, x: 1 };
const sizes = (guess, cands) => { const m = new Map(); for (const c of cands) { const p = mark(guess, c); m.set(p, (m.get(p) || 0) + 1); } return m; };
// How well a guess splits a set of answers: the worst case and the average number left.
export function split(guess, cands) { const m = sizes(guess, cands); let worst = 0, sq = 0; for (const n of m.values()) { worst = Math.max(worst, n); sq += n * n; } return { worst, avg: sq / cands.length, groups: m.size }; }
export function bestGuess(cands, pool) {
  if (cands.length <= 2) return { word: cands[0], worst: cands.length, avg: (cands.length + 1) / 2 };
  let best = null;
  for (const w of pool) { const s = split(w, cands); const key = s.avg - (cands.includes(w) ? 0.001 : 0); if (!best || key < best.key) best = { word: w, key, worst: s.worst, avg: s.avg }; }
  return best;
}
const letterScore = (cands) => { const f = {}; for (const w of cands) for (const ch of new Set(w)) f[ch] = (f[ch] || 0) + 1; return (w) => [...new Set(w)].reduce((a, ch) => a + (f[ch] || 0), 0); };
export function suggestWord(cands, answers, guesses) {
  const pool = cands.length <= 120 ? [...new Set([...cands, ...answers.filter((_, i) => i % 6 === 0)])] : (() => { const sc = letterScore(cands); return answers.map((w) => [sc(w), w]).sort((a, b) => b[0] - a[0]).slice(0, 80).map((x) => x[1]); })();
  return bestGuess(cands, pool);
}

export function createWord(opts) {
  const { answers, guesses = [], seed = 1, boards = 1, hard = false, trick = false } = opts, ok = new Set([...answers, ...guesses]), len = answers[0].length;
  const tries = trick ? null : boards === 1 ? 6 : boards === 2 ? 7 : 9, rng = mulberry32(seed);
  let secret = [], cands = [];
  const s = { v: 1, mode: 'word', boards, hard, trick, len, tries, rows: [], pats: [], solved: [], cur: '', phase: 'play', keys: {}, left: [], msg: '', won: false, score: null };
  const g = {
    get state() { return s; },
    start() {
      const pool = answers.slice(); secret = [];
      for (let i = 0; i < boards; i++) secret.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      cands = trick ? answers.slice() : []; s.rows = []; s.pats = []; s.solved = secret.map(() => -1); s.cur = ''; s.phase = 'play'; s.keys = {}; s.msg = ''; s.won = false; s.score = null; refresh(); return g;
    },
    type(ch) { if (s.phase !== 'play' || !/^[a-z]$/i.test(ch) || s.cur.length >= len) return false; s.cur += ch.toLowerCase(); s.msg = ''; return true; },
    back() { if (s.phase !== 'play' || !s.cur) return false; s.cur = s.cur.slice(0, -1); s.msg = ''; return true; },
    enter() {
      if (s.phase !== 'play') return { ok: false, reason: 'over' };
      if (s.cur.length < len) return fail('Not enough letters');
      if (!ok.has(s.cur)) return fail('Not in the word list');
      if (hard) { const live = s.solved.findIndex((x) => x < 0); if (live >= 0) { const bad = hardBreak(s.cur, s.rows, s.pats.map((p) => p[live])); if (bad) return fail(bad); } }
      const w = s.cur; s.cur = '';
      let pats;
      if (trick) { const m = new Map(); for (const c of cands) { const p = mark(w, c); (m.get(p) || m.set(p, []).get(p)).push(c); }
        let pick = null; for (const [p, list] of m) { const gs = [...p].filter((c) => c === 'g').length; if (!pick || list.length > pick[1].length || (list.length === pick[1].length && gs < pick[2])) pick = [p, list, gs]; }
        cands = pick[1]; pats = [pick[0]]; if (cands.length === 1) secret = [cands[0]]; else secret = [cands[0]]; }
      else pats = secret.map((a) => mark(w, a));
      s.rows.push(w); s.pats.push(pats);
      pats.forEach((p, b) => { if (s.solved[b] < 0 && (trick ? (p === 'g'.repeat(len)) : w === secret[b])) s.solved[b] = s.rows.length - 1; });
      refresh();
      if (s.solved.every((x) => x >= 0)) { s.phase = 'won'; s.won = true; s.score = s.rows.length; }
      else if (tries && s.rows.length >= tries) { s.phase = 'lost'; s.score = null; }
      return { ok: true, patterns: pats, phase: s.phase };
    },
    secret() { return s.phase === 'play' ? null : secret.slice(); },
    // The coach: how many answers each live board could still be, and the guess that splits them best.
    coach() { const lists = candLists(); const live = lists.map((l, b) => (s.solved[b] < 0 ? l : null)).filter(Boolean); const set = live.length ? live.reduce((a, b) => (a.length <= b.length ? a : b)) : [];
      if (!set.length) return { left: s.left, word: null, say: 'Solved.' }; const t = suggestWord(set, answers, guesses);
      return { left: s.left, word: t.word, worst: t.worst, avg: +t.avg.toFixed(1), say: set.length === 1 ? 'Only one word fits: ' + t.word.toUpperCase() + '.' : s.left.join(' / ') + ' words fit. ' + t.word.toUpperCase() + ' leaves at most ' + t.worst + ' (about ' + t.avg.toFixed(1) + ' on average).' }; },
    save: () => JSON.stringify({ s, secret, cands: trick ? cands : [], rngA: null }),
    load(text) { const o = JSON.parse(text); if (!o || !o.s || o.s.v !== 1 || o.s.mode !== 'word' || o.s.boards !== boards || o.s.trick !== trick) throw new Error('not a Starcode Word save'); Object.assign(s, o.s); secret = o.secret; cands = o.cands || []; refresh(); return g; },
  };
  function fail(reason) { s.msg = reason; return { ok: false, reason }; }
  function candLists() { return secret.map((_, b) => (trick ? cands : answers.filter((w) => fits(w, s.rows, s.pats.map((p) => p[b]))))); }
  function refresh() { s.left = trick ? [cands.length] : candLists().map((l) => l.length); s.keys = {};
    s.rows.forEach((w, r) => { for (let b = 0; b < s.pats[r].length; b++) { if (s.solved[b] >= 0 && s.solved[b] < r) continue; for (let i = 0; i < w.length; i++) { const p = s.pats[r][b][i]; if (!s.keys[w[i]] || bestRank[p] > bestRank[s.keys[w[i]]]) s.keys[w[i]] = p; } } }); }
  return g.start();
}
// A plain-text result that gives nothing away: shapes only.
export function shareText(s, label) { const sym = { g: '■', y: '◆', x: '·' }; return 'Starcode ' + label + ' ' + (s.won ? s.score : 'X') + (s.tries ? '/' + s.tries : '') + (s.hard ? '*' : '') + (s.trick ? ' (Trickster)' : '') + '\n' + s.pats.map((p) => p.map((q) => [...q].map((c) => sym[c]).join('')).join(' ')).join('\n'); }

// ---------- Code ----------
export function feedback(guess, secret) { let black = 0; const a = {}, b = {}; for (let i = 0; i < guess.length; i++) { if (guess[i] === secret[i]) black++; else { a[guess[i]] = (a[guess[i]] || 0) + 1; b[secret[i]] = (b[secret[i]] || 0) + 1; } } let white = 0; for (const k of Object.keys(a)) white += Math.min(a[k], b[k] || 0); return [black, white]; }
export function allCodes(symbols, len, dup) { const out = []; const go = (c) => { if (c.length === len) { out.push(c.slice()); return; } for (let i = 0; i < symbols; i++) { if (!dup && c.includes(i)) continue; c.push(i); go(c); c.pop(); } }; go([]); return out; }
const fkey = (f) => f[0] * 10 + f[1];
// The coach for Code: among the guesses allowed, pick the one whose worst feedback group is smallest (Knuth's rule), ties to a code that could still be the answer.
export function codeCoach(cands, all, len) {
  if (cands.length <= 2) return { code: cands[0], worst: cands.length };
  const cap = (a, n) => (a.length <= n ? a : a.filter((_, i) => i % Math.ceil(a.length / n) === 0)), pool = cands.length > 400 ? cap(all, 300) : all, ev = cap(cands, 400), inC = new Set(cands.map((c) => c.join()));
  let best = null; for (const gcode of pool) { const m = new Map(); for (const c of ev) { const k = fkey(feedback(gcode, c)); m.set(k, (m.get(k) || 0) + 1); } let worst = 0; for (const n of m.values()) worst = Math.max(worst, n); const key = worst * 2 + (inC.has(gcode.join()) ? 0 : 1); if (!best || key < best.key) best = { code: gcode, worst: Math.round(worst * cands.length / ev.length), key }; }
  return best;
}
export function createCode(opts = {}) {
  const { kind = 'colors', len = kind === 'digits' ? 4 : 4, symbols = kind === 'digits' ? 10 : 6, dup = kind !== 'digits', tries = 10, seed = 1 } = opts, rng = mulberry32(seed);
  let secret = [], all = [];
  const s = { v: 1, mode: 'code', kind, len, symbols, dup, tries, rows: [], fb: [], phase: 'play', won: false, score: null, left: 0, msg: '' };
  const g = {
    get state() { return s; },
    start() { all = allCodes(symbols, len, dup); secret = all[Math.floor(rng() * all.length)].slice(); s.rows = []; s.fb = []; s.phase = 'play'; s.won = false; s.score = null; s.left = all.length; s.msg = ''; return g; },
    guess(code) {
      if (s.phase !== 'play') return { ok: false, reason: 'over' };
      if (!Array.isArray(code) || code.length !== len || code.some((x) => !Number.isInteger(x) || x < 0 || x >= symbols)) return fail('Fill every slot');
      if (!dup && new Set(code).size !== len) return fail('Each digit once');
      const f = feedback(code, secret); s.rows.push(code.slice()); s.fb.push(f); s.left = cands().length;
      if (f[0] === len) { s.phase = 'won'; s.won = true; s.score = s.rows.length; } else if (s.rows.length >= tries) s.phase = 'lost';
      return { ok: true, black: f[0], white: f[1], phase: s.phase };
    },
    secret() { return s.phase === 'play' ? null : secret.slice(); },
    coach() { const c = cands(); if (s.rows.length === 0) { const o = kind === 'digits' ? [0, 1, 2, 3] : [0, 0, 1, 1]; return { left: c.length, code: o, say: c.length + ' codes fit. A good first guess is ' + o.join(' ') + '.' }; }
      const t = codeCoach(c, all, len); return { left: c.length, code: t.code, worst: t.worst, say: c.length === 1 ? 'One code fits: ' + t.code.join(' ') + '.' : c.length + ' codes fit. ' + t.code.join(' ') + ' leaves at most about ' + t.worst + '.' }; },
    save: () => JSON.stringify({ s, secret }),
    load(text) { const o = JSON.parse(text); if (!o || !o.s || o.s.v !== 1 || o.s.mode !== 'code' || o.s.kind !== kind) throw new Error('not a Starcode Code save'); Object.assign(s, o.s); secret = o.secret; all = allCodes(symbols, len, dup); return g; },
  };
  const cands = () => all.filter((c) => s.rows.every((r, i) => fkey(feedback(r, c)) === fkey(s.fb[i])));
  function fail(reason) { s.msg = reason; return { ok: false, reason }; }
  return g.start();
}

// ---------- Lantern (letter rescue) ----------
// A word is hidden; each wrong letter dims one of seven lanterns, and the last one dimming ends the round. Right letters light the word.
export function createLantern(opts) {
  const { words, seed = 1, lives = 7, min = 5, max = 10 } = opts, rng = mulberry32(seed), pool = words.filter((w) => w.length >= min && w.length <= max);
  let secret = '';
  const s = { v: 1, mode: 'lantern', lives, left: lives, pattern: '', misses: [], tried: [], phase: 'play', won: false, score: null, fit: 0, msg: '' };
  const g = {
    get state() { return s; },
    start() { secret = pool[Math.floor(rng() * pool.length)]; s.left = lives; s.pattern = '_'.repeat(secret.length); s.misses = []; s.tried = []; s.phase = 'play'; s.won = false; s.score = null; s.msg = ''; s.fit = fitting().length; return g; },
    guess(ch) {
      ch = String(ch).toLowerCase(); if (s.phase !== 'play') return { ok: false, reason: 'over' }; if (!/^[a-z]$/.test(ch)) return { ok: false, reason: 'Pick a letter' }; if (s.tried.includes(ch)) return { ok: false, reason: 'Already tried ' + ch.toUpperCase() };
      s.tried.push(ch); const hit = secret.includes(ch);
      if (hit) s.pattern = [...secret].map((c, i) => (c === ch ? c : s.pattern[i])).join(''); else { s.misses.push(ch); s.left--; }
      s.fit = fitting().length;
      if (!s.pattern.includes('_')) { s.phase = 'won'; s.won = true; s.score = s.misses.length; } else if (s.left <= 0) s.phase = 'lost';
      return { ok: true, hit, phase: s.phase };
    },
    secret() { return s.phase === 'play' ? null : secret; },
    // The coach: of the words that still fit the lit letters and the misses, the letter in the most of them.
    coach() { const c = fitting(), f = {}; for (const w of c) for (const ch of new Set(w)) if (!s.tried.includes(ch)) f[ch] = (f[ch] || 0) + 1; const top = Object.entries(f).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      return top ? { left: c.length, letter: top[0], in: top[1], say: c.length + ' words fit. ' + top[0].toUpperCase() + ' is in ' + top[1] + ' of them.' } : { left: c.length, letter: null, say: 'No list word fits: this one is rare.' }; },
    save: () => JSON.stringify({ s, secret }),
    load(text) { const o = JSON.parse(text); if (!o || !o.s || o.s.v !== 1 || o.s.mode !== 'lantern') throw new Error('not a Starcode Lantern save'); Object.assign(s, o.s); secret = o.secret; return g; },
  };
  function fitting() { return pool.filter((w) => w.length === secret.length && [...w].every((c, i) => (s.pattern[i] === '_' ? !s.misses.includes(c) && !s.tried.includes(c) : s.pattern[i] === c))); }
  return g.start();
}
