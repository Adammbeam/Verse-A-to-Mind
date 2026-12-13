// Append-only commerce ledger (double-entry style) and the orders the Stripe webhook records.
// A row names the account debited, the account credited, and the cents. Recording never charges anyone.
export const LEDGER_TABLE = 'CREATE TABLE IF NOT EXISTS commerce_ledger (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, debit TEXT NOT NULL, credit TEXT NOT NULL, cents INTEGER NOT NULL, order_id TEXT, ref TEXT, tag TEXT, note TEXT, ip_hash TEXT, risk INTEGER NOT NULL DEFAULT 0)';
export const ORDERS_TABLE = 'CREATE TABLE IF NOT EXISTS commerce_orders (id TEXT PRIMARY KEY, at TEXT NOT NULL, provider TEXT, ref TEXT, email_hash TEXT, items TEXT, cents INTEGER NOT NULL, status TEXT, pi TEXT, country TEXT, card_country TEXT, card_fp TEXT, ip_hash TEXT, risk INTEGER NOT NULL DEFAULT 0, experiment TEXT, variant TEXT, method TEXT, rail TEXT, tag TEXT)';
export const OUTBOX_TABLE = 'CREATE TABLE IF NOT EXISTS commerce_outbox (id TEXT PRIMARY KEY, at TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT, body TEXT, status TEXT NOT NULL)';

import { planRailFee, postRailFee } from './rail-fees.js';

const slug = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
const cc = (s) => /^[A-Z]{2}$/.test(String(s || '')) ? String(s) : '';
const safeId = (s) => /^[a-z0-9-]{1,40}$/.test(String(s || '')) ? String(s) : '';

export async function ensureCommerce(db) {
  if (!db) return false;
  await db.prepare(LEDGER_TABLE).run();
  await db.prepare(ORDERS_TABLE).run();
  await db.prepare(OUTBOX_TABLE).run();
  return true;
}

/** Published US card rate, as an estimate. Not a balance transaction and not a charge. */
export const cardFeeEstimate = (cents) => {
  const n = Math.max(0, Math.round(Number(cents) || 0));
  return n ? Math.round(n * 29 / 1000) + 30 : 0;
};

export async function appendEntry(db, row) {
  const cents = Math.round(Number(row.cents) || 0);
  if (!db || !row || !row.kind || !row.debit || !row.credit || cents <= 0) return { ok: false };
  const id = row.id || ('led_' + slug(row.kind) + '_' + slug(row.ref || row.order_id || row.at));
  await db.prepare('INSERT OR IGNORE INTO commerce_ledger (id, at, kind, debit, credit, cents, order_id, ref, tag, note, ip_hash, risk) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, row.at || new Date().toISOString(), row.kind, row.debit, row.credit, cents, row.order_id || '', row.ref || id, row.tag || '', String(row.note || '').slice(0, 200), row.ip_hash || '', Math.max(0, Math.min(100, Math.round(Number(row.risk) || 0)))).run();
  return { ok: true, id };
}

export function customersOf(orders) {
  const m = new Map();
  for (const o of orders || []) {
    const k = String(o.email_hash || '');
    if (!k) continue;
    const c = m.get(k) || { email_hash: k, orders: 0, cents: 0, first_at: o.at || '', last_at: o.at || '' };
    c.orders += 1;
    if (o.status !== 'refunded' && o.status !== 'awaiting') c.cents += Math.round(Number(o.cents) || 0);
    if (o.at && (!c.first_at || o.at < c.first_at)) c.first_at = o.at;
    if (o.at && o.at > c.last_at) c.last_at = o.at;
    m.set(k, c);
  }
  return [...m.values()].sort((a, b) => (a.email_hash < b.email_hash ? -1 : 1));
}

export function balancesOf(entries) {
  const m = new Map();
  for (const e of entries || []) {
    const cents = Math.round(Number(e.cents) || 0);
    if (!e.debit || !e.credit || cents <= 0) continue;
    const d = m.get(e.debit) || { account: e.debit, debit: 0, credit: 0 };
    d.debit += cents; m.set(e.debit, d);
    const c = m.get(e.credit) || { account: e.credit, debit: 0, credit: 0 };
    c.credit += cents; m.set(e.credit, c);
  }
  return [...m.values()].map((a) => ({ ...a, net: a.debit - a.credit })).sort((x, y) => (x.account < y.account ? -1 : 1));
}

async function hashOf(ctx, value, prefix) {
  if (!value || !ctx || !ctx.hash) return '';
  return String(await ctx.hash(prefix + value));
}

/**
 * Record a Stripe event the store webhook already accepted. Idempotent on the event ref.
 * Does not change the webhook's answer. ctx.hash keys an email or a card fingerprint; raw values are not stored.
 * ctx.score may return { score } and must not block. ctx.after may queue a receipt; failures are ignored.
 */
export async function noteStripeEvent(db, event, object, ctx = {}) {
  if (!db) return { ok: false };
  await ensureCommerce(db);
  const type = event && event.type;
  const o = object || {};
  const at = new Date().toISOString();
  const md = o.metadata || {};
  const settled = (type === 'checkout.session.completed' && o.payment_status === 'paid') || type === 'checkout.session.async_payment_succeeded';
  if (settled) {
    const ref = String(o.id || '');
    const cents = Math.round(Number(o.amount_total) || 0);
    if (!ref || cents <= 0) return { ok: true, skipped: true };
    let emailHash = '';
    try {
      const stored = await db.prepare('SELECT id, email_hash FROM store_orders WHERE ref=?').bind(ref).first();
      if (stored && stored.email_hash) emailHash = stored.email_hash;
    } catch (_) { /* the store table is optional for this record */ }
    const email = (o.customer_details && o.customer_details.email) || o.customer_email || '';
    if (!emailHash && email) emailHash = await hashOf(ctx, email, 'email:');
    const country = cc(o.customer_details && o.customer_details.address && o.customer_details.address.country);
    const card = o.payment_method_details && o.payment_method_details.card || {};
    const cardCountry = cc(card.country);
    const cardFp = await hashOf(ctx, card.fingerprint || '', 'fp:');
    const ipHash = String(ctx.ipHash || '');
    let risk = 0;
    if (ctx.score) {
      try {
        const s = await ctx.score({ country, cardCountry, emailHash, cardFp, ipHash, cents });
        risk = Math.max(0, Math.min(100, Math.round(Number(s && s.score) || 0)));
      } catch (_) { risk = 0; }
    }
    let orderId = '';
    try {
      const stored = await db.prepare('SELECT id FROM store_orders WHERE ref=?').bind(ref).first();
      if (stored && stored.id) orderId = stored.id;
    } catch (_) { orderId = ''; }
    if (!orderId && md.upgrade && /^ord_[A-Za-z0-9_-]{8,80}$/.test(String(md.upgrade))) orderId = String(md.upgrade);
    if (!orderId) orderId = 'ord_' + slug(ref);
    await db.prepare('INSERT OR IGNORE INTO commerce_orders (id, at, provider, ref, email_hash, items, cents, status, pi, country, card_country, card_fp, ip_hash, risk, experiment, variant, method, rail, tag) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(orderId, at, 'stripe', ref, emailHash, String(md.items || '').slice(0, 200), cents, 'paid', String(o.payment_intent || ''), country, cardCountry, cardFp, ipHash, risk, '', '', safeId(md.method) || 'card', 'stripe', '').run();
    await appendEntry(db, { kind: 'sale', debit: 'rail:stripe', credit: 'revenue', cents, order_id: orderId, ref: 'sale:' + ref, at, note: type });
    const plan = planRailFee(cents, 'stripe', ctx.env);
    if (plan.fee) {
      await appendEntry(db, { kind: 'fee', debit: 'rail-fees', credit: 'rail:stripe', cents: plan.fee, order_id: orderId, ref: 'fee:' + ref, at, note: 'estimate charged to treasury budget line rail-fees' });
      await appendEntry(db, { kind: 'reserve', debit: 'rail-fees', credit: 'equity:reserve', cents: plan.reserve, order_id: orderId, ref: 'reserve:' + ref, at, note: 'set aside fee plus buffer' });
      try { await postRailFee(db, plan, { at, orderId, ref: 'fee:' + ref }); } catch (_) { /* the treasury line is bookkeeping; a miss does not drop the sale */ }
    }
    if (ctx.after) { try { await ctx.after({ orderId, emailHash, cents, ref }); } catch (_) { /* a receipt queue cannot change the record */ } }
    return { ok: true, orderId };
  }
  if (type === 'charge.refunded' && o.payment_intent) {
    const pi = String(o.payment_intent);
    const cents = Math.round(Number(o.amount_refunded || o.amount) || 0);
    const row = await db.prepare('SELECT id, cents FROM commerce_orders WHERE pi=?').bind(pi).first();
    const orderId = row && row.id || '';
    if (row) await db.prepare("UPDATE commerce_orders SET status='refunded' WHERE pi=?").bind(pi).run();
    if (cents > 0) await appendEntry(db, { kind: 'refund', debit: 'revenue', credit: 'rail:stripe', cents, order_id: orderId, ref: 'refund:' + String(o.id || pi) + ':' + cents, at, note: 'charge.refunded' });
    return { ok: true, orderId };
  }
  if (type === 'payout.paid') {
    const cents = Math.round(Number(o.amount) || 0);
    if (cents > 0) await appendEntry(db, { kind: 'payout', debit: 'bank', credit: 'rail:stripe', cents, ref: 'payout:' + String(o.id || at), at, note: 'payout.paid' });
    return { ok: true };
  }
  return { ok: true, skipped: true };
}
