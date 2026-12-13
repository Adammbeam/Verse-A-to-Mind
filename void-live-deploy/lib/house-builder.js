import { REPO } from './verse-repo.js';

export const SEAT = Object.freeze({
  id: 'c7e0000000b1', name: 'HouseBuilder',
  about: 'Crew · runs on Verse\'s clock. Claims one queued job and opens one pull request.',
});
export const LEASE_MS = 45 * 60e3, QUIET_MS = 60 * 60e3, MAX_PRS_DAY = 20, AUD = 'https://a-to-mind.com';
export const WORKFLOW = '.github/workflows/verse-job.yml';
const ISS = 'https://token.actions.githubusercontent.com';
export const paused = (v) => ['off', 'false', 'paused', '0'].includes(String(v == null ? '' : v).trim().toLowerCase());
export const overCap = (n, cap = MAX_PRS_DAY) => Number(n) >= cap;
export const quiet = (hb, now) => { const t = Number(hb) || 0; return t > 0 && now - t >= QUIET_MS; };
export const outsideActive = (seats, selfId) => (seats || []).some((s) => s && s.id !== selfId && !s.crew && !s.off && s.job);
export const branchName = (id) => { const s = String(id || '').replace(/[^A-Za-z0-9._-]+/g, '').slice(0, 80); return s ? 'verse-job/' + s : ''; };

export function withLease(note, now) {
  const name = /^claimed by team:([^·]+)/.exec(String(note || ''));
  const rest = String(note || '').replace(/^claimed by [^·]*·?\s*/i, '').replace(/\s*lease:\d+/g, '').trim();
  const head = (name ? 'claimed by team:' + name[1].trim() + ' · ' : '') + 'lease:' + (now + LEASE_MS);
  return (head + (rest ? ' ' + rest : '')).slice(0, 300);
}
export const leaseUntil = (note) => { const m = /lease:(\d{10,})/.exec(String(note || '')); return m ? Number(m[1]) : 0; };

/** a building claim to put back, or null to keep. A house seat that just spoke resumes its own stale claim. */
export function claimRelease(row, seat, now, houseId = SEAT.id) {
  if (!row || row.state !== 'building') return null;
  const until = leaseUntil(row.note);
  if (!until) return null;
  if (seat && seat.id === houseId && seat.job === row.id && !seat.off && now - Number(seat.seen || 0) < 2 * 60e3) return null;
  const age = now - (until - LEASE_MS);
  if (!seat || seat.off || seat.job !== row.id) return age >= 60e3 ? { id: row.id, why: 'orphaned claim' } : null;
  if (now >= until) return { id: row.id, why: 'lease expired' };
  return null;
}
export const classifyFailure = (text) => (/\b(502|524|429)\b|timeout|timed out|rate limit|ETIMEDOUT|ECONNRESET/i.test(String(text || '')) ? 'transient' : 'permanent');

/** tries is the count already on the row. Transient: 3 tries, then aside. Permanent: one retry, then aside. */
export function afterFailure(tries, kind) {
  const n = (Number(tries) || 0) + 1, transient = kind === 'transient', cap = transient ? 3 : 2, aside = n >= cap;
  return { tries: n, aside, waitMs: !transient || aside ? 0 : [60e3, 5 * 60e3, 15 * 60e3][Math.min(n - 1, 2)], state: aside ? 'set aside' : 'queued' };
}
export const prChoice = (branch, pulls) => {
  const hit = (pulls || []).find((p) => p && (p.branch === branch || p.head === branch));
  return hit ? { action: 'update', number: hit.number } : { action: 'open', number: null };
};
export const reportLine = ({ id, result, link }) => ['house', id, result, link || ''].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 240);
export const planText = ({ id, ask, note, why }) => '# Plan for ' + id + '\n\nNo model produced a change (' + String(why || 'none answered') + '). This pull request is the plan only.\n\n## Job\n\n' + String(ask || '').slice(0, 1500) + '\n\n## Last note\n\n' + String(note || 'none').slice(0, 500) + '\n\n## Next\n\n1. Change only what this job names.\n2. Run the tests for those files, tools/secret-scan.mjs, and tools/review-pr.mjs --gate.\n3. Leave main unmerged.\n';
export const MODEL_CHAIN = Object.freeze([
  { name: 'github-models', url: 'https://models.github.ai/inference/chat/completions' },
  { name: 'github-models-azure', url: 'https://models.inference.ai.azure.com/chat/completions' },
]);
export const nextModel = (failed, chain = MODEL_CHAIN) => { const skip = new Set(failed || []); return (chain || []).find((m) => m && !skip.has(m.name)) || null; };
export function actorOk(c, now) {
  if (!c || c.iss !== ISS || c.repository !== REPO) return false;
  if (String(c.workflow_ref || '') !== REPO + '/' + WORKFLOW + '@refs/heads/main') return false;
  const aud = c.aud;
  if (!(aud === AUD || (Array.isArray(aud) && aud.includes(AUD))) || !c.exp || c.exp * 1000 < now) return false;
  return !c.event_name || c.event_name === 'schedule' || c.event_name === 'workflow_dispatch';
}
export function houseDecision({ hold, paused: off, capped, outside }) {
  if (off) return hold ? 'release' : 'idle';
  if (hold) return 'resume';
  if (capped || outside) return 'idle';
  return 'claim';
}

const b64url = (s) => { const p = String(s).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(p + '='.repeat((4 - p.length % 4) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
let jwks = null, jwksAt = 0;
export async function verifyActionsToken(token, now, fetchFn = fetch) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  let head, body;
  try { head = JSON.parse(new TextDecoder().decode(b64url(parts[0]))); body = JSON.parse(new TextDecoder().decode(b64url(parts[1]))); } catch (_) { return null; }
  if (head.alg !== 'RS256' || !head.kid || !actorOk(body, now)) return null;
  if (!jwks || now - jwksAt > 3600e3) {
    const r = await fetchFn(ISS + '/.well-known/jwks');
    if (!r.ok) return null;
    jwks = await r.json(); jwksAt = now;
  }
  const jwk = (jwks.keys || []).find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  return ok ? body : null;
}
