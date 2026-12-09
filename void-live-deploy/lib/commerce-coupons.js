// Our coupons and a price experiment. Both stay off unless the flag is exactly "on".
// POST /api/store/checkout does not call this. The new rail path does.
import { flagOn } from './commerce-flags.js';
import { ensureCommerce } from './commerce-ledger.js';

export const COUPONS_TABLE = 'CREATE TABLE IF NOT EXISTS commerce_coupons (code TEXT PRIMARY KEY, kind TEXT NOT NULL, amount INTEGER NOT NULL, expires TEXT, max_uses INTEGER, uses INTEGER NOT NULL DEFAULT 0)';

export async function ensureCoupons(db) {
  if (!db) return false;
  await ensureCommerce(db);
  await db.prepare(COUPONS_TABLE).run();
  return true;
}

export function applyCoupon(coupon, cents, now) {
  const amount = Math.max(0, Math.round(Number(cents) || 0));
  if (!coupon || (coupon.kind !== 'percent' && coupon.kind !== 'fixed')) return { cents: amount, applied: false, reason: 'none' };
  if (coupon.expires && String(now || '') > String(coupon.expires)) return { cents: amount, applied: false, reason: 'expired' };
  if (coupon.max_uses != null && Number(coupon.uses) >= Number(coupon.max_uses)) return { cents: amount, applied: false, reason: 'used up' };
  const cut = coupon.kind === 'percent' ? Math.round(amount * Math.min(100, Math.max(0, coupon.amount)) / 100) : Math.max(0, Math.round(coupon.amount));
  const next = Math.max(0, amount - cut);
  return { cents: next, applied: next !== amount, reason: 'ok', off: amount - next };
}

export function priceForRail(env, coupon, cents, now) {
  const amount = Math.max(0, Math.round(Number(cents) || 0));
  if (!flagOn(env, 'COMMERCE_COUPONS')) return { cents: amount, applied: false, reason: 'off' };
  return applyCoupon(coupon, amount, now);
}

export function assignPrice(env, key, arms) {
  const list = Array.isArray(arms) ? arms.filter((a) => a && a.id && Number.isFinite(a.cents)) : [];
  if (!flagOn(env, 'COMMERCE_PRICES') || !list.length) return { on: false, variant: null, cents: null };
  let h = 2166136261;
  for (const c of String(key || '')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const arm = list[h % list.length];
  return { on: true, variant: arm.id, cents: arm.cents };
}

export async function saveCoupon(db, row) {
  await ensureCoupons(db);
  const code = String(row.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,24}$/.test(code)) return { ok: false, error: 'bad code' };
  if (row.kind !== 'percent' && row.kind !== 'fixed') return { ok: false, error: 'bad kind' };
  await db.prepare('INSERT OR REPLACE INTO commerce_coupons (code, kind, amount, expires, max_uses, uses) VALUES (?,?,?,?,?,?)')
    .bind(code, row.kind, Math.round(Number(row.amount) || 0), row.expires || '', row.max_uses == null ? null : Math.round(row.max_uses), Math.round(Number(row.uses) || 0)).run();
  return { ok: true, code };
}

export async function stampExperiment(db, env, orderId, assignment) {
  if (!flagOn(env, 'COMMERCE_PRICES') || !assignment || !assignment.on) return { ok: false, reason: 'off' };
  await ensureCommerce(db);
  await db.prepare('UPDATE commerce_orders SET experiment=?, variant=? WHERE id=?').bind('price', String(assignment.variant || '').slice(0, 40), orderId).run();
  return { ok: true };
}
