// Risk signals on an order. The score is recorded and shown. Nothing is blocked.
const DAY = 86400000;

export function score(info = {}) {
  let s = 0;
  if ((info.emailCount || 0) > 5) s += 25;
  if ((info.ipCount || 0) > 8) s += 25;
  if ((info.cardCount || 0) > 4) s += 20;
  if (info.country && info.cardCountry && info.country !== info.cardCountry) s += 30;
  return Math.min(100, s);
}

export const decision = (n) => ({ block: false, score: Math.max(0, Math.min(100, Math.round(Number(n) || 0))) });

async function count(db, sql, val, since) {
  if (!db || !val) return 0;
  try {
    const row = await db.prepare(sql).bind(val, since).first();
    return Number(row && row.n) || 0;
  } catch (_) { return 0; }
}

export async function scoreOrder(db, info = {}) {
  const since = new Date(Date.now() - DAY).toISOString();
  const emailCount = await count(db, 'SELECT COUNT(*) AS n FROM commerce_orders WHERE email_hash=? AND at>=?', info.emailHash, since);
  const ipCount = await count(db, 'SELECT COUNT(*) AS n FROM commerce_orders WHERE ip_hash=? AND at>=?', info.ipHash, since);
  const cardCount = await count(db, 'SELECT COUNT(*) AS n FROM commerce_orders WHERE card_fp=? AND at>=?', info.cardFp, since);
  const n = score({ ...info, emailCount, ipCount, cardCount });
  return decision(n);
}
