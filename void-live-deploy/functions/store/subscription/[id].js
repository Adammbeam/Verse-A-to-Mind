// GET or POST /store/subscription/<id>?t=<token>  status, and a cancel that does not charge.
import { signingKey } from '../../../lib/store.js';
import { receiptOk, esc } from '../../../lib/layer/commerce-receipt.js';
import { ensureSubs, cancelSub } from '../../../lib/layer/commerce-subs.js';

const ID = /^sub_[A-Za-z0-9_-]{8,80}$/;
const miss = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequest({ request, env, params }) {
  const id = String(params.id || '');
  const url = new URL(request.url);
  if (!ID.test(id) || !(await receiptOk(signingKey(env), id, url.searchParams.get('t') || ''))) return miss();
  if (!env.DB) return miss();
  if (request.method === 'POST') await cancelSub(env.DB, id);
  else if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  await ensureSubs(env.DB);
  const sub = await env.DB.prepare('SELECT id, status, trial_end, renew_at, cancel_at, cents FROM commerce_subs WHERE id=?').bind(id).first();
  if (!sub) return miss();
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>Subscription</title></head><body><h1>Subscription</h1><p>Status ' + esc(sub.status) + '</p><p>Renews ' + esc(sub.renew_at || '') + '</p><p>Trial ends ' + esc(sub.trial_end || '') + '</p>' + (sub.status === 'cancelled' ? '<p>Cancelled ' + esc(sub.cancel_at || '') + '</p>' : '<form method="post"><button>Cancel</button></form>') + '</body></html>';
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' } });
}
