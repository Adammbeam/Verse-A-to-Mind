// Receipts and a printable invoice. The token is an HMAC, so the order id alone is not enough.
// Emailing is flag-gated and has no sender: a held outbox row is the most it can do.
import { flagOn } from './commerce-flags.js';
import { ensureCommerce } from './commerce-ledger.js';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(msg));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function receiptToken(key, id) {
  if (!key || !id) return '';
  return hex(await hmac(key, 'receipt:' + id)).slice(0, 32);
}
export async function receiptOk(key, id, token) {
  if (!key || !id || !token) return false;
  return same(await receiptToken(key, id), String(token));
}

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (c) => '$' + (Math.round(Number(c) || 0) / 100).toFixed(2);

export function receiptHtml(order, { invoice = false } = {}) {
  const o = order || {};
  const items = String(o.items || '').split(',').map((s) => s.trim()).filter(Boolean);
  const rows = items.map((id) => '<tr><td>' + esc(id) + '</td><td>' + esc(o.status || '') + '</td></tr>').join('');
  const title = invoice ? 'Invoice' : 'Receipt';
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + title + ' ' + esc(o.id) + '</title><style>body{font:16px/1.4 sans-serif;margin:2rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;text-align:left}@media print{a{display:none}}</style></head><body><h1>' + title + '</h1><p>Order ' + esc(String(o.id || '').slice(-8).toUpperCase()) + '</p><p>Total ' + esc(usd(o.cents)) + ' · ' + esc(o.status || '') + '</p><table><tr><th>Item</th><th>Status</th></tr>' + rows + '</table><p>Digital goods. Links for downloads stay on the store receipt.</p></body></html>';
}

export async function queueReceiptEmail(env, info) {
  if (!flagOn(env, 'COMMERCE_RECEIPT_EMAIL')) return { queued: false, sent: false, reason: 'off' };
  if (!env || !env.DB || !info || !info.orderId) return { queued: false, sent: false, reason: 'off' };
  await ensureCommerce(env.DB);
  const id = 'out_' + String(info.orderId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  await env.DB.prepare('INSERT OR IGNORE INTO commerce_outbox (id, at, kind, ref, body, status) VALUES (?,?,?,?,?,?)')
    .bind(id, new Date().toISOString(), 'receipt', info.orderId, 'receipt', 'held').run();
  return { queued: true, sent: false, reason: 'no sender' };
}
