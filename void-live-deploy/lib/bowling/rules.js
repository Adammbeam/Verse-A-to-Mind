// Ten-pin scoring, the real way: a strike is 10 plus the next two balls, a spare is 10 plus the next ball, the tenth frame gives fill balls,
// and twelve strikes in a row make 300. Pure functions over the list of pins knocked down by each ball ("rolls"); no browser, no clock.
// The Studio II's bowling scored a spare 15 and a strike 20 and capped at 200; this follows the sport. Idea and first page: Beam (cr/beam/bowling).

export const FRAMES = 10;

/** Pins standing at the start of the next ball, and where the game is. Throws if the rolls are impossible. */
export function position(rolls) {
  let i = 0;
  for (let f = 1; f <= FRAMES; f++) {
    const a = rolls[i];
    if (a === undefined) return { frame: f, ball: 1, pinsUp: 10, done: false };
    check(a, 10);
    if (f < FRAMES) {
      if (a === 10) { i += 1; continue; }
      const b = rolls[i + 1];
      if (b === undefined) return { frame: f, ball: 2, pinsUp: 10 - a, done: false };
      check(b, 10 - a); i += 2; continue;
    }
    // the tenth frame: a third ball only after a strike or a spare, and the pins go back up after each mark
    const b = rolls[i + 1];
    if (b === undefined) return { frame: f, ball: 2, pinsUp: a === 10 ? 10 : 10 - a, done: false };
    check(b, a === 10 ? 10 : 10 - a);
    const mark = a === 10 || a + b === 10, c = rolls[i + 2];
    if (!mark) { if (c !== undefined) throw new Error('no third ball after an open tenth frame'); return { frame: f, ball: 2, pinsUp: 0, done: true }; }
    if (c === undefined) return { frame: f, ball: 3, pinsUp: a === 10 && b < 10 ? 10 - b : 10, done: false };
    check(c, a === 10 && b < 10 ? 10 - b : 10);
    if (rolls[i + 3] !== undefined) throw new Error('too many balls');
    return { frame: f, ball: 3, pinsUp: 0, done: true };
  }
  return { frame: FRAMES, ball: 3, pinsUp: 0, done: true };
}
function check(n, max) { if (!Number.isInteger(n) || n < 0 || n > max) throw new Error('a ball cannot knock down ' + n + ' with ' + max + ' pins standing'); }

/** The scoresheet: per frame the balls, the marks (X, /, -, digits), and the running total (null while a bonus is still to be thrown). */
export function sheet(rolls) {
  const pos = position(rolls), frames = [];
  let i = 0, total = 0;
  const at = (k) => rolls[k];
  for (let f = 1; f <= FRAMES; f++) {
    if (at(i) === undefined) { frames.push({ frame: f, balls: [], marks: [], total: null }); continue; }
    let balls, bonus = null, take;
    if (f < FRAMES) {
      if (at(i) === 10) { balls = [10]; take = 1; bonus = [at(i + 1), at(i + 2)]; }
      else if (at(i + 1) === undefined) { balls = [at(i)]; take = 1; bonus = [undefined]; }
      else { balls = [at(i), at(i + 1)]; take = 2; bonus = at(i) + at(i + 1) === 10 ? [at(i + 2)] : []; }
    } else { balls = rolls.slice(i, i + 3); take = balls.length; bonus = []; }
    const marks = markOf(balls, f === FRAMES);
    const base = balls.reduce((s, n) => s + n, 0), need = bonus.length;
    const have = bonus.filter((n) => n !== undefined);
    const complete = f === FRAMES ? pos.done : (balls.length === (balls[0] === 10 ? 1 : 2) && have.length === need);
    if (complete) { total += base + have.reduce((s, n) => s + n, 0); frames.push({ frame: f, balls, marks, total }); } else frames.push({ frame: f, balls, marks, total: null });
    i += take;
  }
  const done = pos.done, known = frames.filter((x) => x.total !== null);
  return { frames, total: known.length ? known[known.length - 1].total : 0, done, position: pos };
}
function markOf(balls, tenth) {
  const out = [];
  for (let k = 0; k < balls.length; k++) {
    const n = balls[k], prev = balls[k - 1];
    if (n === 10 && (k === 0 || (tenth && (prev === 10 || k === 2 && balls[0] === 10 && prev === 10)))) out.push('X');
    else if (k > 0 && prev !== 10 && prev + n === 10 && (k === 1 || (tenth && k === 2 && balls[0] === 10))) out.push('/');
    else if (tenth && k === 2 && balls[0] !== 10 && balls[0] + balls[1] === 10) out.push(n === 10 ? 'X' : String(n || '-'));
    else if (tenth && k > 0 && prev === 10 && n === 10) out.push('X');
    else out.push(n === 0 ? '-' : String(n));
  }
  return out;
}
/** The best a bowler can still reach from here (twelve strikes in a row give 300). */
export function ceiling(rolls) {
  const filled = rolls.slice(), p = position(filled);
  if (p.done) return sheet(filled).total;
  let s = filled;
  for (let guard = 0; guard < 30 && !position(s).done; guard++) s = s.concat([position(s).pinsUp]);
  return sheet(s).total;
}
