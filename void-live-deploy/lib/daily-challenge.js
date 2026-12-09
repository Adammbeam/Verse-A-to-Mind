// Today's arcade challenge. The day is America/New_York for everyone. The game is picked from that date, so it is the same for every player.

export const GAMES = [
  { id: 'snake', name: 'Verse Snake', href: '/games/snake/?daily=1', max: 400, hint: 'Enter your score' },
  { id: 'pong', name: 'Verse Pong', href: '/games/pong/?daily=1', max: 40, hint: 'Enter your best rally' },
  { id: 'null-sweep', name: 'Null Sweep', href: '/games/null-sweep/?daily=1', max: 84, hint: 'Enter how many safe cells you cleared' },
  { id: 'merge-void', name: 'Merge Verse', href: '/games/merge-void/?daily=1', max: 30000, hint: 'Enter your score' },
  { id: 'void-breaker', name: 'Verse Breaker', href: '/games/void-breaker/?daily=1', max: 250000, hint: 'Enter your score' },
  { id: 'debris-field', name: 'Debris Field', href: '/arcade/?play=debris-field&daily=1', max: 80000, hint: 'Enter your score' },
  { id: 'gap-glide', name: 'Gap Glide', href: '/arcade/?play=gap-glide&daily=1', max: 300, hint: 'Enter your score' },
  { id: 'roguelike', name: 'Voidspire Descent', href: '/games/roguelike/?daily=1', max: 30, hint: 'Enter the depth you reached' },
  { id: 'orbit-catch', name: 'Orbit Catch', href: '/games/orbit-catch/?daily=1', max: 500, hint: 'Enter your score' },
];

const BAD = /\b(fuck|shit|cunt|bitch|asshole|nigger|faggot|retard)\b/i;

export function nyDay(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now));
  const g = (t) => parts.find((p) => p.type === t).value;
  return g('year') + '-' + g('month') + '-' + g('day');
}

export function prevDay(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) - 864e5);
  return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0');
}

export function pick(day, games = GAMES) {
  let n = 2166136261;
  for (const c of String(day || '')) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return games[(n >>> 0) % games.length];
}

export function cleanName(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (s.length < 2 || s.length > 16) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(s)) return '';
  if (BAD.test(s)) return '';
  return s;
}

export function scoreOk(game, score) {
  const n = Number(score);
  return !!(game && Number.isInteger(n) && n >= 0 && n <= game.max);
}

/** The row to store. A lower score does not replace a better one. Twelve tries a day, then stop. */
export function nextRow(prev, name, score, now, maxTries = 12) {
  if (prev && prev.tries >= maxTries) return { error: 'that is enough scores for today' };
  const tries = (prev ? prev.tries : 0) + 1;
  const better = !prev || score >= prev.score;
  return { name: better ? name : prev.name, score: better ? score : prev.score, tries, at: better ? now : prev.at };
}
