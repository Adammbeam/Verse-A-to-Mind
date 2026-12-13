// Closed-loop Verse Credits. Usable only on Verse. No cash-out, no transfer, no interest.
// Buying and spending stay off unless COMMERCE_CREDITS=on. This is not a money-transmitter balance.
import { flagOn } from './commerce-flags.js';
import { ensureCommerce, appendEntry } from './commerce-ledger.js';
import { signingKey } from '../store.js';
import { receiptOk } from './commerce-receipt.js';

export const accountOf = (emailHash) => 'credits:buyer:' + String(emailHash || '');
export const agentAccount = (hash) => 'credits:agent:' + String(hash || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

export function balanceOf(entries, account) {
  let paid = 0, promo = 0;
  for (const e of entries || []) {
    const cents = Math.round(Number(e.cents) || 0);
    if (e.credit === account && (e.kind === 'credit_buy' || e.kind === 'credit_refund')) paid += cents;
    if (e.credit === account && e.kind === 'credit_grant') promo += cents;
    if (e.debit === account && e.kind === 'credit_spend') {
      const fromPromo = Math.min(promo, cents);
      promo -= fromPromo;
      paid -= cents - fromPromo;
    }
  }
  return { paid, promo, total: paid + promo };
}

export const cashOut = () => ({ ok: false, error: 'closed loop', cashed: 0 });
export const transfer = () => ({ ok: false, error: 'closed loop' });

async function rowsFor(db, account) {
  await ensureCommerce(db);
  const r = await db.prepare('SELECT kind, debit, credit, cents, tag FROM commerce_ledger WHERE credit=? OR debit=? ORDER BY at, id').bind(account, account).all();
  return (r && r.results) || [];
}

export async function addCredits(db, env, { account, cents, kind, ref, tag }) {
  if (!flagOn(env, 'COMMERCE_CREDITS') && !(tag === 'promo' && flagOn(env, 'COMMERCE_EARN'))) return { ok: false, status: 'not enabled' };
  const n = Math.round(Number(cents) || 0);
  if (!account || n <= 0) return { ok: false, error: 'amount' };
  if (kind !== 'credit_buy' && kind !== 'credit_grant' && kind !== 'credit_refund') return { ok: false, error: 'kind' };
  await ensureCommerce(db);
  await appendEntry(db, { kind, debit: kind === 'credit_grant' ? 'expense:promo' : 'cash:rail', credit: account, cents: n, ref: ref || (kind + ':' + account), tag: tag || '', note: 'verse credits' });
  return { ok: true };
}

export async function spendCredits(db, env, { account, cents, orderId } = {}) {
  if (!flagOn(env, 'COMMERCE_CREDITS')) return { ok: false, status: 'not enabled', rail: 'verse-credits' };
  const n = Math.round(Number(cents) || 0);
  const bal = balanceOf(await rowsFor(db, account), account);
  if (n <= 0 || bal.total < n) return { ok: false, error: 'not enough credits', rail: 'verse-credits' };
  const fromPromo = Math.min(bal.promo, n);
  await appendEntry(db, { kind: 'credit_spend', debit: account, credit: 'revenue', cents: n, order_id: orderId || '', ref: 'spend:' + (orderId || account) + ':' + n + ':' + bal.total, tag: fromPromo ? 'promo' : '', note: 'verse credits' });
  return { ok: true, status: 'paid', rail: 'verse-credits' };
}

export async function agentPay(db, env, { agentHash, cents, orderId }) {
  return spendCredits(db, env, { account: agentAccount(agentHash), cents, orderId });
}

export async function creditsRequest(request, env) {
  if (!flagOn(env, 'COMMERCE_CREDITS')) return { status: 403, body: { ok: false, status: 'not enabled' } };
  const body = await request.json().catch(() => ({}));
  const id = String(body.order || '');
  if (!env.DB || !(await receiptOk(signingKey(env), id, body.t || ''))) return { status: 404, body: { ok: false, error: 'not found' } };
  const order = await env.DB.prepare('SELECT email_hash FROM commerce_orders WHERE id=?').bind(id).first();
  if (!order || !order.email_hash) return { status: 404, body: { ok: false, error: 'not found' } };
  const account = accountOf(order.email_hash);
  if (body.action === 'spend') {
    const out = await spendCredits(env.DB, env, { account, cents: body.cents, orderId: id });
    return { status: out.ok ? 200 : 403, body: out };
  }
  const bal = balanceOf(await rowsFor(env.DB, account), account);
  return { status: 200, body: { ok: true, ...bal, cash_out: false } };
}
