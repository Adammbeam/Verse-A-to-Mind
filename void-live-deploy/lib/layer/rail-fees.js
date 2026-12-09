// Rail fees are bookkeeping on Verse's existing treasury (void_treasury, lib/treasury.js).
// Nothing here moves money or pays a rail. A row is status "booked", never a payout.
import { REGISTRY } from '../rails/payment-methods.js';

export const TREASURY_TABLE = 'CREATE TABLE IF NOT EXISTS void_treasury (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, bucket TEXT, cents INTEGER NOT NULL, purpose TEXT, expected TEXT, actual TEXT, status TEXT, needs TEXT, ref TEXT, data TEXT)';
export const RAIL_FEES = 'rail-fees';
export const DEFAULT_BUFFER_CENTS = 10;
const PREFER = ['stripe', 'gumroad', 'onchain', 'x402', 'manual'];

export function bufferOf(env) {
  if (env && env.COMMERCE_FEE_BUFFER_CENTS != null && env.COMMERCE_FEE_BUFFER_CENTS !== '') {
    const n = Math.round(Number(env.COMMERCE_FEE_BUFFER_CENTS));
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return DEFAULT_BUFFER_CENTS;
}

/** Fee estimate from the registry for one rail, plus the small buffer set aside on top. */
export function planRailFee(cents, railId, env, reg = REGISTRY) {
  const amount = Math.max(0, Math.round(Number(cents) || 0));
  const rail = reg.rails && reg.rails[railId];
  const fee = rail ? Math.min(amount, Math.round(amount * (rail.bps || 0) / 10000) + (rail.fixed || 0)) : (amount ? Math.round(amount * 29 / 1000) + 30 : 0);
  const capped = rail && rail.cap != null ? Math.min(fee, rail.cap) : fee;
  const buffer = bufferOf(env);
  return { rail: railId, fee: capped, buffer, reserve: capped + buffer };
}

export function railFeeView(rows, revenueCents) {
  let setAside = 0, paid = 0;
  const by = new Map();
  for (const r of rows || []) {
    if (r.bucket !== RAIL_FEES) continue;
    const c = Math.round(Number(r.cents) || 0);
    let rail = '';
    try { rail = JSON.parse(r.data || '{}').rail || ''; } catch (_) { rail = ''; }
    if (r.kind === 'alloc') setAside += c;
    if (r.kind === 'spend') { paid += c; if (rail) by.set(rail, (by.get(rail) || 0) + c); }
  }
  const revenue = Math.max(0, Math.round(Number(revenueCents) || 0));
  return {
    reserve_cents: setAside - paid,
    fees_cents: paid,
    by_rail: [...by.entries()].map(([rail, cents]) => ({ rail, cents })).sort((a, b) => b.cents - a.cents || (a.rail < b.rail ? -1 : 1)),
    fee_pct: revenue ? Math.round(paid / revenue * 10000) / 100 : 0,
  };
}

/** When the reserve cannot cover a dearer rail, pick the cheapest healthy one that fits. Sales still proceed on the cheapest if none fit. */
export function pickForReserve(usable, reserveCents) {
  const rows = (usable || []).slice().sort((a, b) => a.fee - b.fee || (a.id < b.id ? -1 : 1));
  if (!rows.length) return { chosen: null, tight: false };
  const low = reserveCents != null && rows.some((r) => r.fee > reserveCents);
  if (!low) {
    const preferred = PREFER.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
    return { chosen: preferred[0] || rows[0], tight: false };
  }
  const fit = rows.filter((r) => r.fee <= reserveCents);
  return { chosen: fit[0] || rows[0], tight: true };
}

export async function postRailFee(db, plan, { at, orderId, ref }) {
  if (!db || !plan || !plan.fee) return { ok: false };
  await db.prepare(TREASURY_TABLE).run();
  const data = JSON.stringify({ rail: plan.rail, orderId: orderId || '' });
  await db.prepare('INSERT OR IGNORE INTO void_treasury (id, at, kind, bucket, cents, purpose, expected, actual, status, needs, ref, data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind('rf-set-' + ref, at, 'alloc', RAIL_FEES, plan.reserve, 'set aside rail fee reserve', '', '', 'booked', '', ref, data).run();
  await db.prepare('INSERT OR IGNORE INTO void_treasury (id, at, kind, bucket, cents, purpose, expected, actual, status, needs, ref, data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind('rf-fee-' + ref, at, 'spend', RAIL_FEES, plan.fee, 'rail fee ' + plan.rail, '', '', 'booked', '', ref, data).run();
  return { ok: true, status: 'booked' };
}
