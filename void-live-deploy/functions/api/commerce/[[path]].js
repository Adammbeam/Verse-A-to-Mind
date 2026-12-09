// /api/commerce/* owner reports and, later, flag-gated commerce actions.
// GET report and GET customers are owner-only reads. They do not charge.
import { ownerOk } from '../../../lib/guard.js';
import { ensureCommerce } from '../../../lib/layer/commerce-ledger.js';
import { reportOf, byProduct } from '../../../lib/layer/commerce-report.js';
import { customersOf } from '../../../lib/layer/commerce-ledger.js';
import { startPay } from '../../../lib/rails/pay.js';

const json = (b, s = 200) => Response.json(b, { status: s, headers: { 'cache-control': 'no-store' } });

async function rows(db, sql) {
  const r = await db.prepare(sql).all();
  return (r && r.results) || [];
}

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const path = [].concat(params.path || []).join('/');
  if (path === 'pay' && request.method === 'POST') { const out = await startPay(request, env); return json(out.body, out.status); }
  if (request.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
  if (!(await ownerOk(request, env))) return json({ ok: false, error: 'only the owner' }, 403);
  if (!env.DB) return json({ ok: false, error: 'no orders db' }, 503);
  await ensureCommerce(env.DB);
  if (path === 'report') {
    const orders = await rows(env.DB, 'SELECT id, at, items, cents, status, country, card_country, risk, email_hash FROM commerce_orders ORDER BY at LIMIT 1000');
    const entries = await rows(env.DB, 'SELECT at, kind, debit, credit, cents, tag, risk FROM commerce_ledger ORDER BY at LIMIT 2000');
    return json({ ok: true, ...reportOf(orders, entries), products: byProduct(orders) });
  }
  if (path === 'customers') {
    const orders = await rows(env.DB, 'SELECT at, email_hash, cents, status FROM commerce_orders ORDER BY at LIMIT 1000');
    return json({ ok: true, customers: customersOf(orders) });
  }
  return json({ ok: false, error: 'unknown commerce route' }, 404);
}
