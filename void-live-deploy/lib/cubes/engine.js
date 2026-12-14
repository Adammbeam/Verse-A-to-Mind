// Verse Cubes: the rules for the Puzzles, Memory & Quiz family's action puzzles (Q*bert 1982, Qix 1981, Amidar-style claiming, Quiz-show rounds to come).
// Pyramid (hop and paint cubes), Claim (fence off the meadow), Mix and Daily (stages alternate Pyramid then Claim). Pure and seeded: no DOM.
import { createPyramid } from './pyramid.js';
import { createClaim } from './claim.js';
export { W, H } from './pyramid.js';
export const MODES = { mix: { label: 'Mix' }, pyramid: { label: 'Pyramid' }, claim: { label: 'Claim' }, daily: { label: 'Daily' } };
export const dailySeed = (d = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
export function createCubes({ mode = 'mix', seed = 1 } = {}) {
  const alt = mode === 'mix' || mode === 'daily', kind = (n) => (mode === 'pyramid' ? 'pyramid' : mode === 'claim' ? 'claim' : n % 2 ? 'pyramid' : 'claim');
  let n = 1; const make = (carry) => (kind(n) === 'pyramid' ? createPyramid : createClaim)({ seed, stage: alt ? Math.ceil(n / 2) : n, ...carry });
  let cur = make({});
  return { mode, get state() { return cur.state; }, get stageNo() { return n; }, get game() { return cur; },
    tick(dt) { cur.tick(dt); const st = cur.state; if (st.phase === 'clear' && st.clearT <= 0) { const carry = { lives: st.lives, score: st.score }; n++; cur = make(carry); cur.state.events.push({ type: 'stage', stage: n, game: cur.state.game }); } },
    press: (k) => cur.press(k), release: (k) => cur.release(k) };
}
