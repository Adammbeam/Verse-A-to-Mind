// Our own subscriptions. Opening one, charging a renewal, and queueing a win-back note are off
// unless the matching flag is exactly "on". Cancelling does not charge anyone. No mail is sent.
import { flagOn } from './commerce-flags.js';
import { ensureCommerce } from './commerce-ledger.js';
import { adapterFor } from '../rails/adapters.js';

export const PLANS_TABLE = 'CREATE TABLE IF NOT EXISTS commerce_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, cents INTEGER NOT NULL, every TEXT NOT NULL, trial_days INTEGER NOT NULL DEFAULT 0)';
export const SUBS_TABLE = 'CREATE TABLE IF NOT EXISTS commerce_subs (id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, account TEXT NOT NULL, status TEXT NOT NULL, trial_end TEXT, renew_at TEXT, cancel_at TEXT, retries INTEGER NOT NULL DEFAULT 0, cents INTEGER NOT NULL, every TEXT NOT NULL, rail TEXT NOT NULL, customer TEXT, payment_method TEXT)';
export const RETRY_DAYS = [1, 3, 7];
const DAY = 86400000;

export function nextRetry(attempt) {
  const n = Math.round(Number(attempt) || 0);
  return n >= 1 && n <= RETRY_DAYS.length ? RETRY_DAYS[n - 1] : null;
}
const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString();
function addEvery(iso, every) {
  const d = new Date(iso);
  if (every === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}

export async function ensureSubs(db) {
  await ensureCommerce(db);
  await db.prepare(PLANS_TABLE).run();
  await db.prepare(SUBS_TABLE).run();
}

export async function savePlan(db, plan) {
  await ensureSubs(db);
  const id = String(plan.id || '').trim();
  if (!/^[a-z0-9-]{2,40}$/.test(id)) return { ok: false, error: 'bad plan' };
  const every = plan.every === 'year' ? 'year' : 'month';
  await db.prepare('INSERT OR REPLACE INTO commerce_plans (id, name, cents, every, trial_days) VALUES (?,?,?,?,?)')
    .bind(id, String(plan.name || id).slice(0, 80), Math.max(0, Math.round(plan.cents || 0)), every, Math.max(0, Math.round(plan.trial_days || 0))).run();
  return { ok: true, id };
}

export async function openSub(db, env, { planId, account, now, rail, customer, paymentMethod } = {}) {
  if (!flagOn(env, 'COMMERCE_SUBS')) return { ok: false, status: 'not enabled' };
  await ensureSubs(db);
  const plan = await db.prepare('SELECT * FROM commerce_plans WHERE id=?').bind(String(planId || '')).first();
  if (!plan || !account) return { ok: false, error: 'no plan' };
  const at = now || new Date().toISOString();
  const trial = Math.max(0, plan.trial_days || 0);
  const trialEnd = trial ? addDays(at, trial) : '';
  const id = 'sub_' + crypto.randomUUID().replace(/-/g, '');
  await db.prepare('INSERT INTO commerce_subs (id, plan_id, account, status, trial_end, renew_at, cancel_at, retries, cents, every, rail, customer, payment_method) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, plan.id, String(account).slice(0, 80), trial ? 'trialing' : 'active', trialEnd, trial ? trialEnd : addEvery(at, plan.every), '', 0, plan.cents, plan.every, rail || 'stripe', customer || '', paymentMethod || '').run();
  return { ok: true, id, status: trial ? 'trialing' : 'active', trial_end: trialEnd, renew_at: trial ? trialEnd : addEvery(at, plan.every) };
}

export async function cancelSub(db, id, now) {
  await ensureSubs(db);
  const at = now || new Date().toISOString();
  const r = await db.prepare("UPDATE commerce_subs SET status='cancelled', cancel_at=? WHERE id=? AND status!='cancelled'").bind(at, id).run();
  const changes = r && r.changes != null ? r.changes : (r && r.meta && r.meta.changes);
  return { ok: !!changes, status: 'cancelled', cancel_at: at };
}

export async function scheduleRetry(db, id, now) {
  await ensureSubs(db);
  const sub = await db.prepare('SELECT retries FROM commerce_subs WHERE id=?').bind(id).first();
  if (!sub) return { ok: false, error: 'no sub' };
  const days = nextRetry((sub.retries || 0) + 1);
  if (!days) return { ok: false, status: 'stopped' };
  const renewAt = addDays(now, days);
  await db.prepare("UPDATE commerce_subs SET retries=?, status='past_due', renew_at=? WHERE id=?").bind((sub.retries || 0) + 1, renewAt, id).run();
  return { ok: true, days, renew_at: renewAt };
}

export async function renewSub(db, env, id, now) {
  if (!flagOn(env, 'COMMERCE_SUBS_RENEW')) return { ok: false, status: 'not enabled' };
  await ensureSubs(db);
  const sub = await db.prepare('SELECT * FROM commerce_subs WHERE id=?').bind(id).first();
  if (!sub || sub.status === 'cancelled') return { ok: false, error: 'not active' };
  const adapter = adapterFor(sub.rail || 'stripe');
  if (!adapter.chargeSaved) return { ok: false, status: 'not enabled', reason: 'no saved method' };
  const at = now || new Date().toISOString();
  const out = await adapter.chargeSaved({ env, cents: sub.cents, customer: sub.customer, paymentMethod: sub.payment_method, fetchImpl: env.STRIPE_FETCH || fetch });
  if (!out.ok) { const retry = await scheduleRetry(db, id, at); return { ...out, retry }; }
  await db.prepare("UPDATE commerce_subs SET status='active', retries=0, renew_at=? WHERE id=?").bind(addEvery(at, sub.every), id).run();
  return out;
}

export async function queueWinback(db, env, subId) {
  if (!flagOn(env, 'COMMERCE_WINBACK')) return { queued: false, sent: false, reason: 'off' };
  await ensureCommerce(db);
  const id = 'win_' + String(subId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  await db.prepare('INSERT OR IGNORE INTO commerce_outbox (id, at, kind, ref, body, status) VALUES (?,?,?,?,?,?)')
    .bind(id, new Date().toISOString(), 'winback', subId, 'winback', 'held').run();
  return { queued: true, sent: false, reason: 'no sender' };
}
