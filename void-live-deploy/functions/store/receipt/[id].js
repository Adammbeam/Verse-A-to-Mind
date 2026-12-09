// GET /store/receipt/<id>?t=<token>  an HTML receipt. ?view=invoice is the printable invoice.
import { signingKey } from '../../../lib/store.js';
import { ensureCommerce } from '../../../lib/layer/commerce-ledger.js';
import { receiptOk, receiptHtml } from '../../../lib/layer/commerce-receipt.js';

const ID = /^ord_[A-Za-z0-9_-]{8,80}$/;
const miss = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequest({ request, env, params }) {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const id = String(params.id || '');
  const url = new URL(request.url);
  const key = signingKey(env);
  if (!ID.test(id) || !(await receiptOk(key, id, url.searchParams.get('t') || ''))) return miss();
  if (!env.DB) return miss();
  await ensureCommerce(env.DB);
  const order = await env.DB.prepare('SELECT id, items, cents, status, at, provider FROM commerce_orders WHERE id=?').bind(id).first();
  if (!order) return miss();
  const html = receiptHtml(order, { invoice: url.searchParams.get('view') === 'invoice' });
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
