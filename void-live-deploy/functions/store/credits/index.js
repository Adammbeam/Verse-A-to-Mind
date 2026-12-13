// /store/credits/  balance and Pay with Verse. The button does nothing while the flag is off.
import { flagOn } from '../../../lib/layer/commerce-flags.js';
import { signingKey } from '../../../lib/store.js';
import { receiptOk, esc } from '../../../lib/layer/commerce-receipt.js';
import { accountOf, balanceOf } from '../../../lib/layer/commerce-credits.js';
import { ensureCommerce } from '../../../lib/layer/commerce-ledger.js';

async function balance(env, id, token) {
  if (!env.DB || !(await receiptOk(signingKey(env), id, token))) return null;
  await ensureCommerce(env.DB);
  const order = await env.DB.prepare('SELECT email_hash FROM commerce_orders WHERE id=?').bind(id).first();
  if (!order || !order.email_hash) return null;
  const account = accountOf(order.email_hash);
  const r = await env.DB.prepare('SELECT kind, debit, credit, cents, tag FROM commerce_ledger WHERE credit=? OR debit=?').bind(account, account).all();
  return balanceOf((r && r.results) || [], account);
}

export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const url = new URL(request.url);
  const on = flagOn(env, 'COMMERCE_CREDITS');
  const bal = await balance(env, url.searchParams.get('order') || '', url.searchParams.get('t') || '');
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>Verse Credits</title></head><body><h1>Verse Credits</h1><p>A closed balance for Verse only. It does not cash out, it does not transfer, and it pays no interest.</p>' + (bal ? '<p>Balance ' + esc((bal.total / 100).toFixed(2)) + '</p>' : '<p>Open a receipt link to see a balance.</p>') + '<form method="post" action="/api/commerce/credits"><button' + (on ? '' : ' disabled') + '>Pay with Verse</button></form></body></html>';
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
