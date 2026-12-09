// Non-cash ways to earn Verse Credits. Grants are promo, capped, and off unless COMMERCE_EARN=on.
// A browser saying an ad was watched is not a grant. No cash prize and no paid entry.
import { flagOn } from './commerce-flags.js';
import { ensureCommerce, appendEntry } from './commerce-ledger.js';
import { score, decision } from './commerce-fraud.js';

export const DAILY_CAP = 500;
export const AD_NETWORKS = [
  { id: 'gam', name: 'Google Ad Manager rewarded web ads', status: 'stub' },
  { id: 'adsense', name: 'AdSense', status: 'stub' },
  { id: 'applixir', name: 'AppLixir', status: 'stub' },
  { id: 'venatus', name: 'Venatus', status: 'stub' },
  { id: 'playwire', name: 'Playwire', status: 'stub' },
  { id: 'cpmstar', name: 'CPMStar', status: 'stub' },
];
export const EARN_STUBS = ['referral', 'offer-wall', 'survey', 'contribute'];

export function adReward(_env, body = {}) {
  if (body.clientClaim || body.watched) return { ok: false, error: 'a browser claim is not a reward' };
  const net = AD_NETWORKS.find((n) => n.id === body.network);
  if (!net || net.status !== 'live') return { ok: false, status: 'not enabled', needs: 'account', network: body.network || '' };
  return { ok: false, status: 'not enabled' };
}
export const earnStub = (id) => ({ ok: false, status: 'not enabled', id });
export const refundPromo = () => ({ ok: false, error: 'promo credits are not cash' });

export async function grantPromo(db, env, { account, cents, ref, ipHash } = {}) {
  if (!flagOn(env, 'COMMERCE_EARN')) return { ok: false, status: 'not enabled' };
  const n = Math.round(Number(cents) || 0);
  if (!account || n <= 0 || n > DAILY_CAP) return { ok: false, error: 'cap' };
  await ensureCommerce(db);
  const day = new Date().toISOString().slice(0, 10);
  if (ref && await db.prepare('SELECT id FROM commerce_ledger WHERE ref=?').bind(ref).first()) return { ok: false, error: 'already granted' };
  const mine = await db.prepare("SELECT COALESCE(SUM(cents),0) AS n FROM commerce_ledger WHERE kind='credit_grant' AND credit=? AND tag='promo' AND at>=?").bind(account, day).first();
  if ((Number(mine && mine.n) || 0) + n > DAILY_CAP) return { ok: false, error: 'daily cap' };
  const shared = ipHash ? await db.prepare("SELECT COUNT(DISTINCT credit) AS n FROM commerce_ledger WHERE kind='credit_grant' AND tag='promo' AND ip_hash=? AND at>=?").bind(ipHash, day).first() : null;
  const risk = score({ ipCount: Number(shared && shared.n) || 0 });
  await appendEntry(db, { kind: 'credit_grant', debit: 'expense:promo', credit: account, cents: n, ref: ref || ('promo:' + account + ':' + day + ':' + n), tag: 'promo', note: 'earned credits', ip_hash: ipHash || '', risk });
  return { ok: true, risk, ...decision(risk) };
}

// Call site: the arcade daily challenge. Branch cr-new-arcade-daily is not in this base.
// Call arcadeGrant only after the server has accepted the placement. Do not call it from the browser.
export async function arcadeGrant(db, env, input = {}) {
  if (input.paidEntry) return { ok: false, error: 'paid entry is not allowed' };
  if (input.cashOut) return { ok: false, error: 'no cash prize' };
  if (!Number.isFinite(Number(input.score)) || input.score < 0 || input.score > input.maxScore) return { ok: false, error: 'score rejected' };
  return grantPromo(db, env, { account: input.account, cents: input.cents, ref: 'arcade:' + String(input.dayKey || '') + ':' + String(input.account || ''), ipHash: input.ipHash });
}
