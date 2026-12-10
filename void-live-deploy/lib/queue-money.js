// Open build-queue order: money impact, then how recently the job changed. Pure.
// A flake: job is hidden from the open list and from the next claim; it is not deleted.

const PAY = /(?:^|[^a-z0-9])(store|checkout|commerce|stripe|gumroad|x402|webhook)(?![a-z0-9])/i;
const PACK = /(?:^|[^a-z0-9])(store|pack|product)(?![a-z0-9])/i;
const INCOME = /(?:^|[^a-z0-9])(income|revenue|paid|paypal|usdc|membership|subscribe|pricing|price)(?![a-z0-9])/i;
const VISITOR = new Set(['feature', 'shopper', 'will']);

const kindOf = (target) => {
  const t = String(target || '');
  const i = t.indexOf(':');
  return (i > 0 ? t.slice(0, i) : t).toLowerCase();
};

/** a flake: row. Hidden from open lists and claims. The row stays in the table. Pure. */
export const isFlakeJob = (job) => kindOf(job && job.target) === 'flake';

/** 1 payment block, 2 income or a paid product, 3 a visitor feature or fix, 4 a hand-in review, 5 housekeeping. Pure. */
export function moneyBand(job) {
  const target = String((job && job.target) || '');
  const kind = kindOf(target);
  const blob = (target + ' ' + ((job && job.ask) || '') + ' ' + ((job && job.note) || '')).toLowerCase();
  if (PAY.test(blob) || (kind === 'heal' && PACK.test(blob))) return 1;
  if (kind === 'paid' || kind === 'member' || INCOME.test(blob)) return 2;
  if (VISITOR.has(kind)) return 3;
  if (kind === 'review') return 4;
  if (kind === 'flake' || /^auto:codestore\b/i.test(target)) return 5;
  return 5;
}

const ms = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };

/** lower money band first; a newer update, then a newer ask, wins a tie. Pure. */
export function compareJobs(a, b) {
  const d = moneyBand(a) - moneyBand(b);
  if (d) return d;
  const ru = ms(b && b.updated) - ms(a && a.updated);
  if (ru) return ru > 0 ? 1 : -1;
  const ra = ms(b && b.at) - ms(a && a.at);
  if (ra) return ra > 0 ? 1 : -1;
  return String((a && a.id) || '').localeCompare(String((b && b.id) || ''));
}

/** open jobs a board shows and a builder may claim: flake rows left out, money order. Pure. */
export const rankOpen = (jobs) => (jobs || []).filter((j) => j && !isFlakeJob(j)).sort(compareJobs);
