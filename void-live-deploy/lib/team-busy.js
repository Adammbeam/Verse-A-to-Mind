// Keeping the team busy (owner, 2026-11-26: "use teams to help keep each other busy and active"; a job comes the moment a seat checks in).
// Pure helpers for functions/api/team.js and the clock (functions/api/automations/tick.js):
//   - a hand-in waiting "review by team:<name> · PR: <link>" is settled from the pull request itself: merged -> live, closed unmerged -> back
//     on the queue. tools/team-gate.mjs did this on GitHub Actions, which stopped when the workflows were parked, so five hand-ins sat in review.
//   - one short line in #work, at most once an hour: who is free and what is waiting, so members pick up each other's work.
export const FREE_LINE_MS = 60 * 60e3;
const PR_RE = /PR: (https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+))/;
// a change request in Verse's own code store (functions/code/[[path]].js crs/<id>): the hand-in link that needs no GitHub
const CR_RE = /PR: (https:\/\/a-to-mind\.com\/code\/verse\.git\/crs\/([\w.-]{1,40}(?:\/[\w.-]{1,40})?))(?=$|[\s·])/;
/** { url, repo, n } for a GitHub pull request, { url, cr } for a change request in Verse's store, from a review note, or null. Pure. */
export function prOf(note) {
  const s = String(note || ''), c = CR_RE.exec(s);
  if (c) return { url: c[1], cr: c[2] };
  const m = PR_RE.exec(s);
  return m ? { url: m[1], repo: m[2] + '/' + m[3], n: Number(m[4]) } : null;
}
/** what a pull request's state means for the job: 'live' | 'back' | 'wait'. Pure. */
export function settleOf(pr) {
  if (!pr) return 'wait';
  if (pr.merged_at || pr.merged) return 'live';
  if (pr.state === 'closed') return 'back';
  return 'wait';
}
const CR_URL_RE = /(?:PR:\s*|CR:\s*)?(https:\/\/a-to-mind\.com\/code\/verse\.git\/crs\/([A-Za-z0-9._/-]{1,80}))/;
const CR_SHORT_RE = /^(?:refs\/heads\/)?cr\/([A-Za-z0-9._/-]{1,80})$/;
const CR_NOTE_SHORT_RE = /(?:PR:\s*|CR:\s*)cr\/([A-Za-z0-9._/-]{1,80})/;
/** Normalize a Verse CR link (cr/<id> or https://a-to-mind.com/code/verse.git/crs/<id>) -> canonical URL, or ''. Pure. */
export function crLinkOf(raw) {
  const s = String(raw || '').trim();
  const u = /^https:\/\/a-to-mind\.com\/code\/verse\.git\/crs\/([A-Za-z0-9._/-]{1,80})$/.exec(s);
  if (u && !u[1].includes('..')) return s;
  const m = CR_SHORT_RE.exec(s);
  if (m && !m[1].includes('..')) return 'https://a-to-mind.com/code/verse.git/crs/' + m[1];
  return '';
}
/** { id, url } from a review note pointing at a Verse CR, or null. Pure. */
export function crOf(note) {
  const s = String(note || '');
  const u = CR_URL_RE.exec(s);
  if (u && !u[2].includes('..')) return { id: u[2], url: u[1] };
  const m = CR_NOTE_SHORT_RE.exec(s);
  if (m && !m[1].includes('..')) return { id: m[1], url: 'https://a-to-mind.com/code/verse.git/crs/' + m[1] };
  return null;
}
/** What a void_code_cr row's state means for a job: 'live' | 'back' | 'wait'. Pure. */
export function settleCrOf(cr) {
  if (!cr) return 'wait';
  const st = String(cr.state || '').toLowerCase();
  if (st === 'verified') return 'live';
  if (['rolled_back', 'red', 'needs_rebase', 'rejected', 'closed'].includes(st)) return 'back';
  return 'wait';
}

/** the free line: "Free now: A, B. Waiting: 12 jobs; next up: <ask>." in plain words, or '' when there is nothing to say. Pure. */
export function freeLine(freeNames, waiting, topAsk) {
  const free = (freeNames || []).filter(Boolean);
  if (!waiting) return '';
  const who = free.length ? 'Free now: ' + free.slice(0, 8).join(', ') + (free.length > 8 ? ' and ' + (free.length - 8) + ' more' : '') + '.' : 'Nobody is free right now.';
  const top = topAsk ? ' Next up: ' + String(topAsk).replace(/\s+/g, ' ').slice(0, 140) + '.' : '';
  return who + ' Waiting: ' + waiting + (waiting === 1 ? ' job.' : ' jobs.') + top + ' Say {"do":"next"} to take one.';
}

// Jobs that can never be done (owner, 2026-11-26: prune the queue so real work comes up first). Retired, never deleted: state 'retired'
// and a note saying why, so the record stays. A "Repair <branch> until it lands" job whose branch is not on the live repo (it was on the
// old atomeam repo); a Versus job (the owner dropped Versus as a driver); a learn-from-a-site job for a host that is not a real site.
const REPAIR = /^Repair (\S+) until it lands\b/;
const JUNK_HOST = /\b(?:example\.(?:com|org|net)|g\.co|share\.google|adnext\.mobi|localhost|127\.0\.0\.1)\b/i;
/** why a queued job is retired, or '' to keep it. branches: the live repo's branch names (a Set), or null when they could not be read. Pure. */
export function retireWhy(job, branches) {
  const ask = String((job && job.ask) || ''), target = String((job && job.target) || ''), kind = target.split(':')[0];
  const rep = REPAIR.exec(ask);
  if (rep && branches && !branches.has(rep[1])) return 'retired: ' + rep[1] + ' is not a branch on the live repo (it was on the old one)';
  // a job about the old repo's GitHub Actions (that account is flagged; its runs can never be repaired from here)
  if (/github\.com\/atomeam\/void-loop\/(?:actions|pull|commit)/i.test(ask + ' ' + String((job && job.note) || ''))) return 'retired: it is about the old repo (atomeam/void-loop), which is flagged';
  if (kind === 'versus') return 'retired: Versus is no longer a driver (owner, 2026-11-25)';
  if (JUNK_HOST.test(ask) || JUNK_HOST.test(target)) return 'retired: not a real site to learn from';
  if (/^First-time visitor pass:/.test(ask) || /^auto:stranger-/.test(target)) return 'retired: self-reporting noise; a visitor pass files more jobs instead of shipping';
  if (/\blinked to a paid product\b/.test(ask) && (/^tv:/.test(target) || /^want-idea-/.test(String(job && job.id || '')))) return 'retired: TV-and-radio product idea is not a current Verse priority';
  if (/^build ".+" on .+\([^)]* has it/.test(ask)) return 'retired: a clone of another product is not the most important work right now';
  if (/^fill a gap:\s*a stackexchange gap, id \d+/i.test(ask)) return 'retired: generic Stack Exchange gap with no visitor ask or acceptance gate';
  if (/AutoSalvage GitHub find \(one-off/.test(ask)) return 'retired: one-off repo look, not the most important work right now';
  return '';
}
/** branch names from a git smart-HTTP ref list. Pure. */
export function branchesOf(refsText) {
  const out = new Set(); for (const m of String(refsText || '').matchAll(/[0-9a-f]{40} refs\/heads\/(\S+)/g)) out.add(m[1]); return out;
}

// Never idle (owner, 2026-11-26: "staying productive and standing by are opposites"). When the queue holds nothing a seat can take, Verse
// makes a job, in this order: review a hand-in another seat is waiting on (a review goes to a free seat, not the owner); the next row of the
// ranked build list in docs/capability-gaps.md that has no job yet. A first-time-visitor pass is not a job: it filed more jobs instead of shipping.
export const GAPS_URL = 'https://raw.githubusercontent.com/Adammbeam/Verse-A-to-Mind/main/docs/capability-gaps.md';
const slugOf = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
/** the ranked build list of docs/capability-gaps.md -> [{ rank, job, slug, ask }]. Pure. */
export function gapsOf(md) {
  const part = String(md || '').split(/^## Ranked build list\s*$/m)[1];
  if (!part) return [];
  const out = [];
  for (const line of part.split(/^## /m)[0].split('\n')) {
    const c = line.split('|').map((x) => x.trim());
    if (c.length < 6 || !/^\d+$/.test(c[1])) continue;
    const [rank, job, why, page] = [Number(c[1]), c[2], c[3], c[4].replace(/`/g, '')];
    out.push({ rank, job, slug: slugOf(job), ask: ('Capability gap #' + rank + ': ' + job + '. ' + why + ' Here is what Verse lacks on ' + page + ' (docs/capability-gaps.md row ' + rank + '). Post your approach first, search and salvage, then build the smallest useful version in one pull request.').slice(0, 400) });
  }
  return out;
}
/** the job a free seat is given when nothing is queued for it. `open` = the targets already on the queue (any state but retired),
 *  `review` = the oldest hand-in waiting on another seat ({ id, note }), `gaps` = gapsOf(...). -> { id, ask, target }, or null when there is no review or new gap. Pure. */
export function makeWorkOf({ name, now, open = [], review = null, gaps = [] }) {
  const has = new Set(open), stamp = now.toString(36);
  if (review) {
    const pr = prOf(review.note), target = 'review:' + review.id;
    if (pr && !has.has(target)) return { id: 'rev-' + stamp, target, ask: 'Review the hand-in ' + pr.url + ' (job ' + review.id + '): read the diff, run its tests and node tools/pre-pr.mjs, then post "merge" or what to fix in the pull request and hand this in with done and a note.' };
  }
  for (const g of gaps) if (!has.has('gap:' + g.slug)) return { id: 'gap-' + stamp, target: 'gap:' + g.slug, ask: g.ask };
  return null; // do not invent a visitor-pass job: those filled the board with self-reporting instead of shipping
}
/** a made job closes with a note, not a pull request (its work is a review verdict or filed jobs). Pure. */
export const noteJob = (target) => /^(?:review:|auto:stranger-|auto:codestore$)/.test(String(target || ''));
