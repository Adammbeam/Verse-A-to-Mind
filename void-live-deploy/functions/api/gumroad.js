// Retired sale ping. POST /api/gumroad answers 410 { error: 'checkout unavailable' }.
// Membership and receipts come from Stripe checkout. The helpers below only read sales already stored.
import { ownerAccount } from '../../lib/guard.js';
import { unlockFor, sellerMatches } from '../../lib/gumroad.js';
import { ensureStoreTables } from '../../lib/store-db.js';
import { ensureTables } from '../../lib/void-me.js';
import { parsePing } from '../../lib/earnings.js';

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export { parsePing };

async function verifySale(env, p, unlock) {
  if (!env.GUMROAD_ACCESS_TOKEN) { // no API token: the keyed ping is trusted on its own, but only from Atom's seller account
    if (!sellerMatches(p, env.GUMROAD_SELLER_ID)) return { ok: false, why: 'not trusted: different seller' };
    if (String(p.disputed) === 'true' || String(p.chargebacked) === 'true') return { ok: false, why: 'not trusted: disputed' };
    return { ok: true, subscription_id: p.subscription_id || null, how: String(p.test) === 'true' ? 'owner test purchase' : 'keyed ping' };
  }
  let j = null;
  try {
    const r = await (env.GUMROAD_FETCH || fetch)('https://api.gumroad.com/v2/sales/' + encodeURIComponent(p.sale_id), { headers: { authorization: 'Bearer ' + env.GUMROAD_ACCESS_TOKEN } });
    j = await r.json();
  } catch (_) { return { ok: false, why: 'not verified: Gumroad API unreachable' }; }
  const s = j && j.success && j.sale;
  if (!s || s.id !== p.sale_id) return { ok: false, why: 'not verified: sale not found' };
  if (unlockFor({ product_permalink: s.product_permalink, product_id: s.product_id }) !== unlock) return { ok: false, why: 'not verified: different product' };
  if (s.refunded || s.chargedback || s.disputed) return { ok: false, why: 'not verified: refunded or disputed' };
  return { ok: true, subscription_id: s.subscription_id || p.subscription_id || null };
}

export async function onRequestPost() {
  // Checkout is Stripe only. This route no longer records a sale, sets a tier, or queues work.
  return reply(410, { ok: false, error: 'checkout unavailable' });
}

// A sale recorded for this Verse that was not trusted then (a ping from before a rule changed) is applied now, under today's rules.
// Only keyed pings are ever recorded, so this is the same as the ping arriving again; a sale with a later refund, dispute, cancellation
// or end on record is left alone, as is one already linked to another Verse. -> the tier set, or null. Called by /api/members.
export async function relinkRecorded(env, voidId) {
  if (!voidId) return null;
  await ensureStoreTables(env);
  const rows = (await env.DB.prepare("SELECT s.id, s.raw FROM void_sales s WHERE s.void_id = ? AND s.resource = 'sale' AND s.verified = 0 AND NOT EXISTS (SELECT 1 FROM void_sales d WHERE d.resource IN ('refund', 'dispute', 'cancellation', 'subscription_ended') AND (d.sale_id = s.sale_id OR (s.subscription_id IS NOT NULL AND d.subscription_id = s.subscription_id))) ORDER BY s.at DESC LIMIT 5").bind(voidId).all()).results || [];
  let hit = null;
  for (const r of rows) {
    const p = parsePing(r.raw);
    const unlock = unlockFor(p);
    if (!unlock || !p.sale_id || String(p.refunded) === 'true') continue;
    const v = await verifySale(env, p, unlock);
    if (v.ok) { hit = { id: r.id, p, unlock, v }; break; }
  }
  if (!hit) return null;
  const now = new Date().toISOString();
  try {
    await env.DB.prepare('INSERT INTO void_accounts (user_id, tier, sale_id, subscription_id, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, sale_id = excluded.sale_id, subscription_id = excluded.subscription_id, updated = excluded.updated')
      .bind(voidId, hit.unlock.tier, hit.p.sale_id, hit.v.subscription_id, now).run();
  } catch (_) { return null; } // that sale is already linked to another Verse
  await env.DB.prepare('UPDATE void_sales SET verified = 1, effect = ? WHERE id = ?').bind('tier ' + hit.unlock.tier + ' (applied later)', hit.id).run();
  return hit.unlock.tier;
}

// A buyer links their own purchase to their own Verse, with the Order ID from the Gumroad receipt and the email they paid with
// (owner, 2026-10-30: "i paid and everything just now and it went nowhere"). This covers a purchase made with no ?void= on the
// link (bought signed out, from another page, or from Gumroad itself). The sale must be a keyed ping already in void_sales, or,
// with GUMROAD_ACCESS_TOKEN set, a sale Gumroad's API returns. The same rules as the ping apply: verifySale, no later refund,
// dispute, cancellation or end, and one sale links to one Verse only. A ping made for another Verse (url_params.void) stays
// with that Verse. -> { ok: true, tier } or { ok: false, status, why }. Called by POST /api/members { do: 'claim' }.
const DOWN_SQL = "SELECT COUNT(*) AS n FROM void_sales d WHERE d.resource IN ('refund', 'dispute', 'cancellation', 'subscription_ended') AND (d.sale_id = ? OR (? IS NOT NULL AND d.subscription_id = ?))";
export async function claimSale(env, voidId, ref, email) {
  const sid = String(ref || '').trim(), mail = String(email || '').trim().toLowerCase();
  if (!voidId) return { ok: false, status: 401, why: 'sign in with your passkey first' };
  if (!/^[A-Za-z0-9=_+/-]{6,80}$/.test(sid) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { ok: false, status: 400, why: 'give the Order ID from your Gumroad receipt and the email you paid with' };
  await ensureStoreTables(env); await ensureTables(env);
  let rows = (await env.DB.prepare("SELECT id, raw FROM void_sales WHERE resource = 'sale' AND sale_id = ? ORDER BY at DESC LIMIT 5").bind(sid).all()).results || [];
  if (!rows.length && /^\d{4,20}$/.test(sid)) { // the receipt can show the order number in place of the sale id
    const recent = (await env.DB.prepare("SELECT id, raw FROM void_sales WHERE resource = 'sale' ORDER BY at DESC LIMIT 500").all()).results || [];
    rows = recent.filter((r) => String(parsePing(r.raw).order_number || '') === sid);
  }
  let p = null, rowId = null;
  for (const r of rows) { const q = parsePing(r.raw); if (unlockFor(q)) { p = q; rowId = r.id; break; } }
  if (!p && env.GUMROAD_ACCESS_TOKEN && !/^\d+$/.test(sid)) { // no ping on record: read the sale back from Gumroad itself
    let j = null;
    try { j = await (await (env.GUMROAD_FETCH || fetch)('https://api.gumroad.com/v2/sales/' + encodeURIComponent(sid), { headers: { authorization: 'Bearer ' + env.GUMROAD_ACCESS_TOKEN } })).json(); } catch (_) { j = null; }
    const s = j && j.success && j.sale;
    if (s && s.id === sid) p = { sale_id: s.id, email: s.email, product_id: s.product_id, product_permalink: s.product_permalink, subscription_id: s.subscription_id || '', refunded: String(!!(s.refunded || s.chargedback || s.disputed)) };
  }
  if (!p) return { ok: false, status: 404, why: 'Verse has no record of that order yet. Gumroad sends it a minute after you pay, so try again soon.' };
  const unlock = unlockFor(p);
  if (!unlock) return { ok: false, status: 404, why: 'that order is not a MultiVerse membership' };
  if (String(p.email || '').trim().toLowerCase() !== mail) return { ok: false, status: 403, why: 'that email is not the one on this order' };
  const owner = p.url_params && p.url_params.void;
  if (owner && owner !== voidId) return { ok: false, status: 409, why: 'that order was made for another Verse' };
  if (String(p.refunded) === 'true') return { ok: false, status: 403, why: 'that order was refunded' };
  const sub = p.subscription_id || null;
  const down = await env.DB.prepare(DOWN_SQL).bind(p.sale_id, sub, sub).first();
  if (down && down.n > 0) return { ok: false, status: 403, why: 'that membership was refunded, disputed or cancelled' };
  const v = rowId ? await verifySale(env, p, unlock) : { ok: true, subscription_id: sub }; // an API sale was verified as it was read
  if (!v.ok) return { ok: false, status: 403, why: 'Verse cannot confirm that order (' + v.why + ')' };
  const held = await env.DB.prepare('SELECT user_id FROM void_accounts WHERE sale_id = ?').bind(p.sale_id).first();
  if (held && held.user_id !== voidId) return { ok: false, status: 409, why: 'that order already unlocks another Verse' };
  const now = new Date().toISOString();
  try {
    await env.DB.prepare('INSERT INTO void_accounts (user_id, tier, sale_id, subscription_id, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, sale_id = excluded.sale_id, subscription_id = excluded.subscription_id, updated = excluded.updated')
      .bind(voidId, unlock.tier, p.sale_id, v.subscription_id, now).run();
  } catch (_) { return { ok: false, status: 409, why: 'that order already unlocks another Verse' }; }
  if (rowId) await env.DB.prepare('UPDATE void_sales SET verified = 1, effect = ?, void_id = ? WHERE id = ?').bind('tier ' + unlock.tier + ' (claimed with the receipt)', voidId, rowId).run();
  return { ok: true, tier: unlock.tier };
}

// A buyer joins the Verse team with the Order ID and email from the receipt (functions/api/team.js joinMember), for a product whose license
// key they cannot find. The sale must be a keyed ping already in void_sales, or, with GUMROAD_ACCESS_TOKEN set, a sale Gumroad's API
// returns; it must be one of the store products that open the team (ids, slugs), paid with that email, and not refunded, disputed,
// cancelled or ended. -> { ok: true, sale } (Gumroad's sale id) or { ok: false, status, why }
export async function findMemberSale(env, ref, email, ids = [], slugs = []) {
  const sid = String(ref || '').trim(), mail = String(email || '').trim().toLowerCase();
  if (!/^[A-Za-z0-9=_+/-]{6,80}$/.test(sid) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return { ok: false, status: 400, why: 'give the Order ID from your Gumroad receipt and the email you paid with' };
  await ensureStoreTables(env); await ensureTables(env);
  const fits = (q) => ids.includes(String(q.product_id || '')) || slugs.includes(String(q.product_permalink || q.permalink || '').replace(/^.*\/l\//, '').toLowerCase());
  let p = null;
  for (const r of ((await env.DB.prepare("SELECT raw FROM void_sales WHERE resource = 'sale' AND sale_id = ? ORDER BY at DESC LIMIT 5").bind(sid).all()).results || [])) { const q = parsePing(r.raw); if (fits(q)) { p = q; break; } }
  if (!p && env.GUMROAD_ACCESS_TOKEN && !/^\d+$/.test(sid)) {
    let j = null;
    try { j = await (await (env.GUMROAD_FETCH || fetch)('https://api.gumroad.com/v2/sales/' + encodeURIComponent(sid), { headers: { authorization: 'Bearer ' + env.GUMROAD_ACCESS_TOKEN } })).json(); } catch (_) { j = null; }
    const s = j && j.success && j.sale;
    if (s && s.id === sid) p = { sale_id: s.id, email: s.email, product_id: s.product_id, product_permalink: s.product_permalink, subscription_id: s.subscription_id || '', refunded: String(!!(s.refunded || s.chargedback || s.disputed)) };
  }
  if (!p || !fits(p)) return { ok: false, status: 404, why: 'Verse has no record of that order for a team product yet. Use the license key from the receipt instead.' };
  if (String(p.email || '').trim().toLowerCase() !== mail) return { ok: false, status: 403, why: 'that email is not the one on this order' };
  if (String(p.refunded) === 'true' || String(p.disputed) === 'true' || String(p.chargebacked) === 'true') return { ok: false, status: 403, why: 'that order was refunded or disputed' };
  const sub = p.subscription_id || null;
  const down = await env.DB.prepare(DOWN_SQL).bind(p.sale_id, sub, sub).first();
  if (down && down.n > 0) return { ok: false, status: 403, why: 'that purchase was refunded, disputed or cancelled' };
  return { ok: true, sale: String(p.sale_id) };
}

// The owner's own purchase links itself (coordinator, 2026-10-30: "buyers should never have to paste an Order ID"). Gumroad makes a
// test ping only when the creator buys their own product, so a trusted test sale that reached Verse with no Verse id belongs to the
// owner. It is linked to the account the owner signs in with: an account with a passkey the owner bound (void_owner_passkeys, which
// only READ_TOKEN can write). The usual rules still hold: Atom's seller, the membership product, verifySale, no later refund,
// dispute, cancellation or end, and a sale already linked to a Verse stays there. -> the tier set, or null. Called by /api/members.
export async function linkOwnerTest(env, voidId) {
  if (!voidId) return null;
  await ensureStoreTables(env); await ensureTables(env);
  if (!(await ownerAccount(env, voidId))) return null; // the shared owner check (lib/guard.js)
  const rows = (await env.DB.prepare("SELECT s.id, s.raw FROM void_sales s WHERE s.resource = 'sale' AND s.void_id IS NULL AND s.raw LIKE '%test=true%' AND NOT EXISTS (SELECT 1 FROM void_accounts a WHERE a.sale_id = s.sale_id) AND NOT EXISTS (SELECT 1 FROM void_sales d WHERE d.resource IN ('refund', 'dispute', 'cancellation', 'subscription_ended') AND (d.sale_id = s.sale_id OR (s.subscription_id IS NOT NULL AND d.subscription_id = s.subscription_id))) ORDER BY s.at DESC LIMIT 5").all()).results || [];
  for (const r of rows) {
    const p = parsePing(r.raw), unlock = unlockFor(p);
    if (String(p.test) !== 'true' || !unlock || !p.sale_id || String(p.refunded) === 'true' || (p.url_params && p.url_params.void)) continue;
    const v = await verifySale(env, p, unlock);
    if (!v.ok) continue;
    const now = new Date().toISOString();
    try {
      await env.DB.prepare('INSERT INTO void_accounts (user_id, tier, sale_id, subscription_id, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET tier = excluded.tier, sale_id = excluded.sale_id, subscription_id = excluded.subscription_id, updated = excluded.updated') // void-review: ok (one write tried at a time on purpose: the loop stops at the first sale that links, at most 5 tries)
        .bind(voidId, unlock.tier, p.sale_id, v.subscription_id, now).run();
    } catch (_) { continue; }
    await env.DB.prepare('UPDATE void_sales SET verified = 1, effect = ?, void_id = ? WHERE id = ?').bind('tier ' + unlock.tier + ' (owner test purchase, linked to the owner)', voidId, r.id).run(); // void-review: ok (runs once: the loop returns right after it)
    return unlock.tier;
  }
  return null;
}
