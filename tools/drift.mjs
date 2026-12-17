// Verse ask-guessing drift test: pure scoring, drift map and job lines.
//   node tools/drift.test.mjs           pure tests (no site, no model)
//   imported by tools/drift-bench.mjs
//
// Real ask -> Verse card 1 (screenshot) -> blind agent guesses the ask from the
// signed-out screenshot -> Verse card 2 -> blind agent guesses again -> Verse
// card 3 -> score the drift between ask 1 and guess 2. A card that survives
// three rounds intact means Verse made what people meant; wherever it drifts,
// Verse built the wrong thing or built it unclearly.

export const FILLER = new Set(
  'would say can able automatically automatic without human intervention thing something just really simply need want a an the of to for and or i my our me we us you your he she it they them'.split(' ')
);

function words(text) {
  const out = [];
  for (const raw of String(text || '').toLowerCase().split(/[^a-z0-9']+/)) {
    const w = raw.replace(/'/g, '');
    if (w.length < 2 || FILLER.has(w)) continue;
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** meaning match between an ask and a guess, 0..10. Pure: word overlap scaled,
 * boosted when the guess keeps the ask's key nouns. */
export function meaningMatch(ask, guess) {
  const a = words(ask), b = words(guess);
  if (!a.length || !b.length) return 0;
  const inter = a.filter((w) => b.includes(w)).length;
  const union = new Set([...a, ...b]).size;
  const jaccard = union ? inter / union : 0;
  let score = Math.round(jaccard * 10);
  // keep the ask's key content words (length >= 4) present in the guess
  const key = a.filter((w) => w.length >= 4);
  if (key.length) {
    const kept = key.filter((w) => b.includes(w)).length / key.length;
    score = Math.round((score * 0.6) + (kept * 4));
  }
  return Math.max(0, Math.min(10, score));
}

/** score the drift between the original ask and the second guess, 0..10
 * (0 = no drift, Verse made what was meant; 10 = total drift).
 * Polarity: meaningMatch returns 0..10 (higher = better match), so drift =
 * 10 - meaning means higher meaning = lower drift = green/survived on /drift/.
 *   meaning   : 0..10 meaning match (ask vs guess 2), higher = better
 *   skillAsk  : the skill the original ask routed to
 *   skillGuess: the skill guess 2 would route to ('' when unknown)
 *   textLeak  : does a card show internal text (welcome dump, 41k, paths)
 *   phoneReadable: is the card readable at phone width
 * Pure apart from meaningMatch. */
export function scoreDrift(ask, guess2, { skillAsk = '', skillGuess = '', textLeak = false, phoneReadable = true } = {}) {
  const meaning = meaningMatch(ask, guess2);
  let drift = 10 - meaning;
  if (skillAsk && skillGuess && skillAsk !== skillGuess) drift += 2; // wrong skill
  if (textLeak === true) drift += 2; // internal text leaked
  if (phoneReadable === false) drift += 1; // unreadable on phone
  return { meaning, skillAsk, skillGuess, skillMatch: Boolean(skillAsk && skillGuess && skillAsk === skillGuess), textLeak, phoneReadable, drift: Math.max(0, Math.min(10, drift)) };
}

/** one round's record. */
export function roundRecord({ ask, guess1, guess2, card1, card2, card3, shots = [], score }) {
  return { ask, guess1, guess2, shots: [card1, card2, card3].filter(Boolean), score, at: new Date().toISOString() };
}

/** drift map: heat grid of skill (ask) x skill (guess) -> average drift.
 * Returns markdown table rows. Pure. */
export function driftMap(entries = []) {
  const skills = [...new Set([...entries.map((e) => e.skillAsk), ...entries.map((e) => e.skillGuess)].filter(Boolean))];
  if (!skills.length) return 'No skills recorded yet.';
  // grid[skillAsk][skillGuess] = drifts
  const grid = {};
  for (const e of entries) {
    if (!e.skillAsk || !e.skillGuess) continue;
    grid[e.skillAsk] = grid[e.skillAsk] || {};
    grid[e.skillAsk][e.skillGuess] = grid[e.skillAsk][e.skillGuess] || [];
    grid[e.skillAsk][e.skillGuess].push(e.score.drift);
  }
  const avg = (ds) => { if (!ds || !ds.length) return '-'; return Math.round((ds.reduce((s, d) => s + d, 0) / ds.length) * 10) / 10; };
  let out = '| ask skill \\\\ guess skill | ' + skills.join(' | ') + ' |\n';
  out += '|' + ' --- |'.repeat(skills.length + 1) + '\n';
  for (const sa of skills) {
    out += '| ' + sa + ' ';
    for (const sg of skills) out += '| ' + avg((grid[sa] && grid[sa][sg]) || []) + ' ';
    out += '|\n';
  }
  return out;
}

/** job lines to file: one job per ask with its 3 screenshot paths and drift. Pure. */
export function jobLines(entries = []) {
  const lines = [];
  for (const e of entries) {
    lines.push('- drift test: "' + e.ask + '" (drift ' + e.score.drift + '/10, meaning ' + e.score.meaning + '/10)');
    lines.push('  screenshots: ' + e.shots.join(', '));
    lines.push('  guess 1: ' + e.guess1 + '; guess 2: ' + e.guess2);
  }
  return lines.join('\n');
}
