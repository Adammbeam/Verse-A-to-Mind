// Baseball for Verse's arcade (void-live-deploy/games/baseball/): the rules, with no DOM and one state object that survives JSON.
// You bat AND pitch against Verse, so one player works out of the box (the old TV cartridge needed two people). Pitching: pick a pitch and a spot on a
// 5 by 5 target (the middle 3 by 3 is the strike zone). Batting: one-button timing against the pitch's flight time. Verse pitches by the count and says why;
// Verse bats by reading the pitches you repeat and says why. Rolled from the state's own seeded number, so a seed replays the same game.
// Idea and one-button timing from Beam's cr/beam/baseball; the pitchers, the count, the runners, extra innings and the explained opponent are written here.
//   create({ seed, innings, level }) -> s    verseThrows(s) -> pitch    throwPitch(s, { type, x, y }) -> pitch    verseSwing(s, pitch) -> { swing, err, why }
//   resolve(s, pitch, swing) -> s (swing: null to take the pitch, or { err } with err = swing time minus arrival time, in ms)
export const PITCHES = { fast: { name: 'Fastball', ms: 640, diff: 0 }, slider: { name: 'Slider', ms: 760, diff: 0.06 }, curve: { name: 'Curveball', ms: 900, diff: 0.1 }, change: { name: 'Change-up', ms: 980, diff: 0.08 } };
export const LEVELS = { easy: 60, normal: 41, hard: 30 }; // how many ms Verse's swing is off by, typically
export const POP = { easy: 0.06, normal: 0.08, hard: 0.1 }; // how much harder Verse hits a ball it times well (tuned by tools/baseball.test.mjs: about 2, 4.5 and 7 runs in nine innings)
export const MAX_INNINGS = 12;

function next(s) { let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = (s) => (next(s) + next(s) + next(s) - 1.5) * 2;
const say = (s, text) => { s.log.push(text); if (s.log.length > 60) s.log.shift(); };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const inZone = (x, y) => x >= 1 && x <= 3 && y >= 1 && y <= 3;
export const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

export function create({ seed = (Math.random() * 4294967296) >>> 0, innings = 3, level = 'normal' } = {}) {
  return { rng: seed >>> 0, seed: seed >>> 0, innings: clamp(Math.round(innings) || 3, 1, 9), level: LEVELS[level] ? level : 'normal', inning: 1, half: 'top', batting: 'you', outs: 0, balls: 0, strikes: 0, bases: [0, 0, 0], score: { you: 0, verse: 0 }, over: null,
    log: ['Play ball! You bat first. Tap Swing when the ball reaches the plate.'], recent: [], thrown: { you: 0, verse: 0 }, stats: { pitches: 0, swings: 0, hits: 0, homers: 0, strikeouts: 0, walks: 0, whiffs: 0, atBats: 0, struckOut: 0 }, last: null };
}
const roundTo = (n) => Math.round(n);
/** Verse on the mound (you are batting): it reads the count and your last result, and says why. */
export function verseThrows(s) {
  const types = Object.keys(PITCHES), lastT = s.last && s.last.pitch ? s.last.pitch.type : null; let type, x, y, why;
  const cell = () => [1 + Math.floor(next(s) * 3), 1 + Math.floor(next(s) * 3)];
  if (s.balls >= 3) { type = 'fast'; [x, y] = [2, 2]; why = 'three balls: Verse throws a fastball down the middle so it does not walk you'; }
  else if (s.strikes === 2) { type = next(s) < 0.5 ? 'change' : 'curve'; x = next(s) < 0.5 ? 0 + 4 * Math.floor(next(s) * 2) : 1 + Math.floor(next(s) * 3); y = x === 0 || x === 4 ? 1 + Math.floor(next(s) * 3) : 4; why = 'two strikes: Verse throws a ' + PITCHES[type].name.toLowerCase() + ' off the plate and hopes you chase'; }
  else if (s.balls > s.strikes) { type = next(s) < 0.6 ? 'fast' : 'slider'; [x, y] = cell(); why = 'behind in the count: Verse needs a strike, so it throws one in the zone'; }
  else { const pool = types.filter((t) => t !== lastT); type = pool[Math.floor(next(s) * pool.length)]; [x, y] = next(s) < 0.45 ? [next(s) < 0.5 ? 1 : 3, next(s) < 0.5 ? 1 : 3] : cell(); why = 'Verse mixes it up: a ' + PITCHES[type].name.toLowerCase() + ' on the ' + (x === 2 && y === 2 ? 'middle' : 'edge') + (lastT ? ', not the same pitch twice' : ''); }
  return { type, x, y, ms: PITCHES[type].ms, why, by: 'verse' };
}
/** your pitch: where it really goes is a little off the target, and more so as you tire (every 25 pitches) and on the hard pitches. */
export function throwPitch(s, { type = 'fast', x = 2, y = 2 } = {}) {
  type = PITCHES[type] ? type : 'fast'; const spread = 0.35 + PITCHES[type].diff * 3 + Math.floor(s.thrown.you / 25) * 0.12;
  const ax = clamp(Math.round(clamp(+x, 0, 4) + gauss(s) * spread), 0, 4), ay = clamp(Math.round(clamp(+y, 0, 4) + gauss(s) * spread), 0, 4);
  s.recent.push(type); if (s.recent.length > 8) s.recent.shift(); s.thrown.you++;
  return { type, x: ax, y: ay, aimX: x, aimY: y, ms: PITCHES[type].ms, why: '', by: 'you' };
}
/** Verse at bat: it guesses your next pitch from the ones you repeat; guessing right makes it swing on time, guessing wrong throws its timing off. */
export function verseSwing(s, pitch) {
  const counts = {}; for (const t of s.recent.slice(0, -1)) counts[t] = (counts[t] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0], guess = top && top[1] >= 2 ? top[0] : null, zone = inZone(pitch.x, pitch.y);
  const edge = zone && (pitch.x !== 2 || pitch.y !== 2), near = !zone && pitch.x >= 0 && pitch.x <= 4 && Math.abs(pitch.x - clamp(pitch.x, 1, 3)) + Math.abs(pitch.y - clamp(pitch.y, 1, 3)) === 1;
  const chase = s.level === 'easy' ? 0.5 : s.level === 'hard' ? 0.18 : 0.3, p = zone ? (edge ? 0.66 : 0.82) : near ? chase + (s.strikes === 2 ? 0.25 : 0) : 0.04;
  if (next(s) >= p) return { swing: false, why: zone ? 'Verse takes the pitch and lets it go by' : 'Verse lays off the pitch outside the zone' };
  const sigma = LEVELS[s.level] * (guess === pitch.type ? 0.7 : 1), shift = guess && guess !== pitch.type ? (PITCHES[guess].ms - PITCHES[pitch.type].ms) * 0.7 : 0;
  return { swing: true, err: roundTo(gauss(s) * sigma + shift), why: guess ? (guess === pitch.type ? 'Verse sat on the ' + PITCHES[guess].name.toLowerCase() + ': you threw it ' + counts[guess] + ' times lately' : 'Verse was looking for a ' + PITCHES[guess].name.toLowerCase() + ', so the ' + PITCHES[pitch.type].name.toLowerCase() + ' fooled its timing') : 'Verse has no read on you yet and swings at what it sees' };
}
function runnersMove(s, n) { // the batter takes base n (1..4); runners move up n bases, and a runner past third scores
  let runs = 0; const nb = [0, 0, 0];
  for (let i = 2; i >= 0; i--) if (s.bases[i]) { const to = i + 1 + (n === 4 ? 3 : n === 1 && i === 1 ? 2 : n); if (to >= 3 + 1) runs++; else nb[to - 1] = 1; }
  if (n === 4) runs++; else nb[n - 1] = 1; s.bases = nb; return runs;
}
function walk(s) { const [a, b, c] = s.bases; let runs = 0; if (a && b && c) runs = 1; s.bases = [1, a ? 1 : b, a && b ? 1 : c]; return runs; }
function out(s, n = 1) { s.outs += n; return s.outs >= 3; }
function endAtBat(s) { s.balls = 0; s.strikes = 0; }
function endHalf(s) {
  s.outs = 0; s.balls = 0; s.strikes = 0; s.bases = [0, 0, 0];
  const ghost = () => { if (s.inning > s.innings) { s.bases = [0, 1, 0]; say(s, 'Extra innings: a runner starts on second.'); } }; // the extra-innings runner keeps long ties short
  if (s.half === 'top') { s.half = 'bot'; s.batting = 'verse'; if (s.inning >= s.innings && s.score.verse > s.score.you) { s.over = 'verse'; return; } say(s, 'Bottom of the ' + ordinal(s.inning) + '. You pitch.'); ghost(); return; }
  if (s.inning >= s.innings && s.score.you !== s.score.verse) { s.over = s.score.you > s.score.verse ? 'you' : 'verse'; return; }
  if (s.inning >= MAX_INNINGS) { s.over = 'tie'; return; }
  s.inning++; s.half = 'top'; s.batting = 'you'; say(s, (s.inning > s.innings ? 'Extra innings! ' : '') + 'Top of the ' + ordinal(s.inning) + '. You bat.'); ghost();
}
export function resolve(s, pitch, swing) {
  if (s.over) return s; const you = s.batting === 'you', st = s.stats, zone = inZone(pitch.x, pitch.y); let kind, text, runs = 0, endBat = false, side = s.batting;
  if (you) { st.pitches++; if (swing) st.swings++; }
  if (!swing) { if (zone) { kind = 'strike'; text = 'Called strike.'; s.strikes++; } else { kind = 'ball'; text = 'Ball.'; s.balls++; } }
  else if (Math.abs(swing.err) > 140) { kind = 'whiff'; text = 'Swing and a miss! ' + (swing.err < 0 ? 'Early.' : 'Late.'); s.strikes++; if (you) st.whiffs++; }
  else {
    const edge = zone && (pitch.x !== 2 || pitch.y !== 2), q = clamp(1 - Math.abs(swing.err) / 140 - (zone ? (edge ? 0.12 : 0) : 0.3), 0, 1);
    const power = q * 0.9 + (next(s) - 0.5) * 0.6 - 0.12 + (you ? 0 : POP[s.level]) + (swing.err < 0 ? 0.04 : 0) - PITCHES[pitch.type].diff * 0.5, pull = swing.err < -30 ? 'pulled' : swing.err > 30 ? 'sliced the other way' : 'hit up the middle';
    if (power > 1.0) { kind = 'homer'; text = 'HOME RUN! ' + pull + '.'; }
    else if (power > 0.85) { kind = next(s) < 0.22 ? 'triple' : 'double'; text = (kind === 'triple' ? 'Triple! ' : 'Double! ') + pull + '.'; }
    else if (power > 0.6) { kind = 'single'; text = 'Single, ' + pull + '.'; }
    else if (power > 0.3) { const r = next(s); kind = r < 0.4 ? 'groundout' : r < 0.75 ? 'flyout' : 'lineout'; text = { groundout: 'Grounder, thrown out at first.', flyout: 'Fly ball, caught.', lineout: 'Line drive, right at the fielder.' }[kind]; }
    else { kind = 'foul'; text = 'Foul ball.'; if (s.strikes < 2) s.strikes++; }
  }
  if (kind === 'single' || kind === 'double' || kind === 'triple' || kind === 'homer') { runs = runnersMove(s, { single: 1, double: 2, triple: 3, homer: 4 }[kind]); endBat = true; if (you) { st.hits++; st.atBats++; if (kind === 'homer') st.homers++; } }
  else if (kind === 'groundout' || kind === 'flyout' || kind === 'lineout') {
    endBat = true; if (you) st.atBats++; const before = s.outs;
    if (kind === 'groundout' && s.bases[0] && before < 2 && next(s) < 0.45) { s.bases[0] = 0; text = 'Double play! Grounder, two outs.'; kind = 'doubleplay'; out(s); }
    else if (kind === 'flyout' && s.bases[2] && before < 2 && next(s) < 0.7) { s.bases[2] = 0; runs = 1; text = 'Sacrifice fly: the runner scores after the catch.'; }
    else if (kind === 'groundout' && s.bases[2] && before < 2 && next(s) < 0.5) { s.bases[2] = 0; runs = 1; text = 'Grounder, out at first, and the runner scores from third.'; }
    out(s);
  } else if (s.strikes >= 3) { kind = 'strikeout'; text = (swing ? 'Strike three, swinging.' : 'Strike three, looking.'); endBat = true; if (you) { st.struckOut++; st.atBats++; } else st.strikeouts++; out(s); }
  else if (s.balls >= 4) { kind = 'walk'; text = 'Ball four: a walk.'; runs = walk(s); endBat = true; if (you) st.walks++; }
  if (runs) { s.score[side] += runs; text += ' ' + runs + ' run' + (runs > 1 ? 's' : '') + ' score' + (runs > 1 ? '' : 's') + '.'; }
  if (endBat) endAtBat(s);
  s.last = { kind, text, runs, pitch, swing: swing ? { err: swing.err } : null, by: side };
  say(s, (side === 'you' ? 'You: ' : 'Verse: ') + text);
  if (s.outs >= 3) { say(s, 'Three outs.'); endHalf(s); }
  else if (s.half === 'bot' && s.inning >= s.innings && s.score.verse > s.score.you) { s.over = 'verse'; }
  if (s.over) say(s, s.over === 'tie' ? 'Called a tie after ' + MAX_INNINGS + ' innings.' : (s.over === 'you' ? 'You win ' : 'Verse wins ') + s.score.you + ' to ' + s.score.verse + '.');
  return s;
}
