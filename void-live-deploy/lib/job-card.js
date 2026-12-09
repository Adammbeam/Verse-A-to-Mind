// Pure builders for ready-to-build A1 job cards from blank/not-helpful answers, misses, and failed site checks (ask-19477).
// No DOM, storage, or network dependencies; outputs are bounded and sanitized for public #work threads.
const SKILL_RE = /^[a-z0-9][a-z0-9_-]{0,32}$/i;
const clean = (s, max = 160) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const slugOf = (s) => clean(s, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'new-ask';
const skillSlug = (s) => {
  const m = /^(?:skill:)?([a-z0-9][a-z0-9_-]{0,32})$/i.exec(clean(s, 48));
  return m && SKILL_RE.test(m[1]) ? m[1].toLowerCase() : '';
};

/** True when a miss/feedback fallback indicates a blank, unreached, or unhelpful answer. Pure. */
export function isBlankOrWeak(fallback) {
  const f = clean(fallback, 60).toLowerCase();
  return /^(?:not-helpful|blank|empty|none|unreached)$/.test(f) || /not built yet/i.test(f);
}

/** Suggest concrete target repo files for a miss, blank answer, or failed site check. Pure. */
export function suggestFiles({ ask = '', route = null, skill = '', kind = '', why = [] } = {}) {
  const sk = skillSlug(skill || (route && route.route === 'skill' ? route.skill : ''));
  if (sk) return ['void-live-deploy/skills/' + sk + '.js', 'tools/' + sk + '.test.mjs'];
  const reasons = (Array.isArray(why) ? why : [why]).map((x) => clean(x, 120)).filter(Boolean);
  if (reasons.some((w) => /^(?:layout:|console:)/i.test(w))) return ['void.html', 'tools/visitor-pass.mjs'];
  if (kind === 'blank') return ['void-live-deploy/functions/api/answer.js', 'void-live-deploy/lib/no-answer.js', 'tools/no-answer.test.mjs'];
  if (kind === 'site') return ['void-live-deploy/functions/api/answer.js', 'tools/visitor-pass.mjs'];
  const s = slugOf(ask);
  return ['void-live-deploy/skills/' + s + '.js', 'void-live-deploy/skills/order/0900-' + s, 'tools/' + s + '.test.mjs'];
}

function formatCard({ title, goal, files, acceptance }) {
  const fList = (files || []).filter(Boolean).join(', ');
  const body = [
    title,
    '',
    '- Goal: ' + goal,
    '- Files: ' + fList,
    '- Acceptance: ' + acceptance,
    '- Ship as a code-store CR: node tools/codestore.mjs push --ref HEAD --to cr/<seat>/<slug>.',
  ].join('\n').slice(0, 1200);
  return { title, goal, files, acceptance, body };
}

/** Build a structured A1 job card from a miss/feedback row (`{ ask, count, fallback, route }`). Pure. */
export function buildMissCard(c = {}) {
  const ask = clean(c.ask, 140) || 'missing ask';
  const fallback = clean(c.fallback, 60);
  const route = c.route || null;
  const sk = skillSlug(route && route.route === 'skill' ? route.skill : '');
  const weak = /^(?:not-helpful|blank|empty|none|unreached)$/i.test(fallback);
  const kind = sk ? 'skill' : weak ? 'blank' : 'new-skill';
  const files = suggestFiles({ ask, route, kind });
  const title = sk
    ? `A1: Fix ${sk} skill match for "${ask}"`
    : weak
      ? `A1: Fix blank or unhelpful answer for "${ask}"`
      : `A1: Handle visitor ask "${ask}"`;
  const count = Math.max(1, Math.floor(Number(c.count) || 1));
  const reason = fallback ? ` (fallback: ${fallback})` : '';
  const goal = sk
    ? `update ${sk} matching and answer output so "${ask}" (${count}x${reason}) returns a direct, accurate card.`
    : weak
      ? `replace the blank or unhelpful reply for "${ask}" (${count}x${reason}) with a clear, working answer or skill route.`
      : `build or route a concise, offline-safe handler for "${ask}" (${count}x${reason}) with no placeholder output.`;
  const acceptance = `asking "${ask}" returns a useful, non-blank card and node --test ${files[files.length - 1]} passes.`;
  return formatCard({ title, goal, files, acceptance });
}

/** Build a structured A1 job card from a failed visitor-pass / site-test check (`{ ask, why, skill }`). Pure. */
export function buildSiteCheckCard(r = {}) {
  const ask = clean(r.ask, 140) || 'site check';
  const why = (Array.isArray(r.why) ? r.why : [r.why]).map((x) => clean(x, 120)).filter(Boolean);
  const sk = skillSlug(r.skill);
  const files = suggestFiles({ ask, skill: sk, kind: 'site', why });
  const whyText = why.length ? why.join('; ') : 'failed check';
  const title = `A1: Fix failed site check for "${ask}"`;
  const goal = `resolve site-check failure (${whyText}) when asking "${ask}" so the live card renders cleanly and answers accurately.`;
  const acceptance = `visitor-pass / site-test check for "${ask}" passes with no console or layout errors and node --test ${files[files.length - 1]} passes.`;
  return formatCard({ title, goal, files, acceptance });
}
