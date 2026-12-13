// Live check for checkout truth: the 4 pages answer 200, and the store's provider decides whether quantity is locked.
// node tools/checkout-truth.live.mjs [origin]
const origin = process.argv[2] || 'https://a-to-mind.com';
let bad = 0;
for (const s of ['terms', 'refunds', 'cancel', 'contact']) {
  const r = await fetch(origin + '/' + s + '/', { redirect: 'manual' });
  const ok = r.status === 200; if (!ok) bad++;
  console.log((ok ? 'ok  ' : 'BAD ') + '/' + s + '/ ' + r.status);
}
const st = await fetch(origin + '/api/store/status').then((r) => r.json()).catch(() => ({}));
console.log('provider ' + st.provider + (st.provider === 'stripe' ? ' (one-session checkout, real quantities)' : ' (quantity locked to 1)'));
process.exit(bad ? 1 : 0);
