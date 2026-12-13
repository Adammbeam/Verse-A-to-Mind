// Live check for checkout truth: the 4 pages answer 200, and the store's provider decides whether quantity is locked.
// node tools/checkout-truth.live.mjs [origin]
const origin = process.argv[2] || 'https://a-to-mind.com';
const pages = ['terms', 'refunds', 'cancel', 'contact'];
const res = await Promise.all(pages.map((s) => fetch(origin + '/' + s + '/', { redirect: 'manual' })));
let bad = 0;
pages.forEach((s, i) => { const ok = res[i].status === 200; if (!ok) bad++; console.log((ok ? 'ok  ' : 'BAD ') + '/' + s + '/ ' + res[i].status); });
const sr = await fetch(origin + '/api/store/status');
if (!sr.ok) throw new Error('HTTP ' + sr.status);
const st = await sr.json();
console.log('provider ' + st.provider + (st.provider === 'stripe' ? ' (one-session checkout, real quantities)' : ' (quantity locked to 1)'));
process.exit(bad ? 1 : 0);
