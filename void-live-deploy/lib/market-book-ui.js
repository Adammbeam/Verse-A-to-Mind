/**
 * The Markets page's alerts, portfolio and staking: the form and the lists, drawn from lib/market-book.js and priced by the same live feed the open quote uses
 * (lib/live-quote.js: Coinbase's ticker for a coin, Verse's /api/markets for a share). Kept on this device. mount({ root, M, LQ, api, sym }) -> { stop }.
 */
import * as B from './market-book.js';

const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } e.append(...kids.flat().filter((x) => x != null)); return e; };
const sg = (v) => (v >= 0 ? '+' : '\u2212');
const plain = (n, d = 4) => String(+n.toFixed(d));

export function mount({ root, M, LQ, api, sym = '', store = localStorage, notify = true }) {
  let book = B.load(store); const quotes = {}, feeds = new Map(); let stopped = false, tickAt = 0;
  const money = (v) => M.fmtPrice(v), pct = (v) => sg(v) + Math.abs(v).toFixed(2) + '%', col = (v) => (v == null ? '' : v >= 0 ? 'up' : 'down');
  const keep = () => B.save(store, book);

  // ---- the page's own boxes
  const say = h('p', { class: 'note', role: 'status', style: 'margin:6px 0 0' });
  const field = (label, props) => h('label', { class: 'vh-wrap', style: 'display:flex;flex-direction:column;font-size:12px;color:var(--soft);gap:2px' }, label, h('input', { class: 'box', style: 'width:120px', autocomplete: 'off', inputmode: 'decimal', ...props }));
  const aSym = field('Symbol', { name: 'asym', value: sym, inputmode: 'text', 'aria-label': 'Alert symbol' }), aPrice = field('Price', { name: 'aprice', placeholder: '50,000', 'aria-label': 'Alert price' });
  const aDir = h('select', { class: 'box', 'aria-label': 'Above or below', style: 'min-height:40px' }, h('option', { value: 'above', text: 'Above' }), h('option', { value: 'below', text: 'Below' }));
  const aList = h('ul', { class: 'list', id: 'alerts' }), pList = h('ul', { class: 'list', id: 'holdings' }), tot = h('p', { id: 'bookTotal', style: 'font-size:18px;margin:6px 0 0' });
  const fs = {}; const hf = (k, label, ph, extra) => { fs[k] = field(label, { name: k, placeholder: ph, ...(extra || {}) }); return fs[k]; };
  const askOk = h('button', { type: 'button', hidden: '', text: 'Allow notifications' });
  const form = (a, b) => h('div', { class: 'row', style: 'align-items:flex-end' }, ...a, b);
  const addAlert = h('button', { type: 'button', class: 'go', text: 'Set alert', onclick: () => {
    const r = B.addAlert(book, { sym: resolveSym(aSym.querySelector('input').value), dir: aDir.value, price: aPrice.querySelector('input').value });
    say.textContent = r.why || ''; if (r.why) return; book = r.book; keep(); aPrice.querySelector('input').value = ''; sync(); } });
  const addHold = h('button', { type: 'button', class: 'go', text: 'Save holding', onclick: () => {
    const v = (k) => fs[k].querySelector('input').value, r = B.setHolding(book, { sym: resolveSym(v('hsym')), qty: v('hqty'), cost: v('hcost'), staked: v('hstk'), apy: v('hapy') });
    say.textContent = r.why || ''; if (r.why) return; book = r.book; keep(); for (const k of ['hqty', 'hcost', 'hstk', 'hapy']) fs[k].querySelector('input').value = ''; sync(); } });
  const csv = h('button', { type: 'button', text: 'Download CSV', onclick: () => { const a = h('a', { href: 'data:text/csv;charset=utf-8,' + encodeURIComponent(B.toCsv(book)), download: 'verse-portfolio.csv' }); document.body.append(a); a.click(); a.remove(); } });
  root.replaceChildren(
    h('h2', { text: 'Price alerts' }), form([aSym, h('label', { style: 'display:flex;flex-direction:column;font-size:12px;color:var(--soft);gap:2px' }, 'When', aDir), aPrice], addAlert), aList,
    h('h2', { text: 'Portfolio and staking' }), tot,
    form([hf('hsym', 'Symbol', 'BTC', { value: sym, inputmode: 'text', 'aria-label': 'Holding symbol' }), hf('hqty', 'Amount', '0.5'), hf('hcost', 'Cost each', '60,000'), hf('hstk', 'Staked', '0'), hf('hapy', 'Rate a year %', '3.1')], addHold), pList,
    h('div', { class: 'row' }, csv, askOk), say);
  const resolveSym = (t) => { const r = M.resolve(String(t || '').trim()); return r ? r.sym : String(t || '').trim(); };

  // ---- drawing
  function draw() {
    const now = quotes;
    aList.replaceChildren(...book.alerts.map((a) => { const q = now[a.sym], go = q ? B.toGo(a, q.price) : null;
      return h('li', {}, h('div', { class: 'open', style: 'display:flex;justify-content:space-between;gap:8px;width:100%;align-items:center' },
        h('div', {}, h('b', { text: a.sym }), h('small', { text: ' ' + (a.dir === 'above' ? 'at or above ' : 'at or below ') + money(a.price) })),
        h('div', { class: 'n', style: 'text-align:right;flex:1' }, h('div', { text: q ? money(q.price) : '\u2013' }), h('small', { class: a.fired ? 'up' : '', text: a.fired ? 'Rang ' + new Date(a.fired).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : go == null ? '' : plain(Math.max(go, 0), 2) + '% to go' })),
        a.fired ? h('button', { type: 'button', text: 'Set again', onclick: () => { book = B.rearm(book, a.id); keep(); sync(); } }) : null,
        h('button', { type: 'button', 'aria-label': 'Remove the ' + a.sym + ' alert', text: '\u00d7', onclick: () => { book = B.removeAlert(book, a.id); keep(); sync(); } }))); }));
    pList.replaceChildren(...book.holdings.map((x) => { const q = now[x.sym], v = B.valueOf(x, q);
      const staking = x.staked ? h('small', { text: 'Staked ' + plain(x.staked) + (x.apy != null ? ' at ' + plain(x.apy, 2) + '% a year' + (v.perYear != null ? ' \u00b7 about ' + plain(v.perYear) + ' ' + x.sym + ' a year (' + money(v.perYearValue) + '), ' + plain(v.perDay, 6) + ' a day' : '') : ' \u00b7 add a rate to see the reward') }) : null;
      return h('li', {}, h('div', { class: 'open', style: 'display:flex;justify-content:space-between;gap:8px;width:100%;align-items:center' },
        h('div', {}, h('b', { text: x.sym }), h('small', { text: ' ' + plain(x.qty) + (x.cost != null ? ' at ' + money(x.cost) : '') }), staking ? h('div', {}, staking) : null),
        h('div', { class: 'n', style: 'text-align:right;flex:1' }, h('div', { text: v.value == null ? '\u2013' : money(v.value) }),
          h('small', { class: col(v.gain), text: v.gain == null ? (v.day == null ? '' : 'today ' + sg(v.day) + money(Math.abs(v.day))) : sg(v.gain) + money(Math.abs(v.gain)) + ' (' + pct(v.gainPct) + ')' })),
        h('button', { type: 'button', 'aria-label': 'Remove ' + x.sym, text: '\u00d7', onclick: () => { book = B.removeHolding(book, x.sym); keep(); sync(); } }))); }));
    const t = B.totals(book, now); tot.replaceChildren();
    if (book.holdings.length) tot.append(h('b', { text: money(t.value) }), t.day != null ? h('small', { class: col(t.day), text: '  today ' + sg(t.day) + money(Math.abs(t.day)) }) : '', t.gain != null ? h('small', { class: col(t.gain), text: '  all time ' + sg(t.gain) + money(Math.abs(t.gain)) + ' (' + pct(t.gainPct) + ')' }) : '', t.perYearValue ? h('small', { text: '  staking pays about ' + money(t.perYearValue) + ' a year' }) : '', t.missing.length ? h('small', { text: '  no price for ' + t.missing.join(', ') }) : '');
  }

  // ---- prices: a feed per symbol in the book
  function ring(list) {
    for (const a of list) {
      const msg = a.sym + ' is ' + (a.dir === 'above' ? 'at or above ' : 'at or below ') + money(a.price) + ' (now ' + money(quotes[a.sym].price) + ')';
      say.textContent = msg; try { if (notify && typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Verse Markets', { body: msg }); } catch (_) {}
    }
  }
  function got(s, price, pc) {
    if (stopped || !(price > 0)) return; quotes[s] = { price, pct: Number.isFinite(pc) ? pc : (quotes[s] || {}).pct };
    const c = B.checkAlerts(book, s, price); if (c.rung.length) { book = c.book; keep(); ring(c.rung); }
    if (Date.now() - tickAt > 400) { tickAt = Date.now(); draw(); }
  }
  function sync() {
    const want = new Set([...book.alerts.filter((a) => !a.fired).map((a) => a.sym), ...book.holdings.map((x) => x.sym)]);
    for (const [s, f] of feeds) if (!want.has(s)) { f.stop(); feeds.delete(s); }
    for (const s of want) if (!feeds.has(s)) feeds.set(s, follow(s));
    askOk.hidden = !(notify && typeof Notification !== 'undefined' && Notification.permission === 'default' && book.alerts.length); draw();
  }
  function follow(s) {
    const r = M.resolve(s), f = { stop() { this.off = true; clearInterval(this.t); if (this.s) this.s(); } };
    const poll = async () => { const j = await api('s=' + encodeURIComponent(s) + '&r=5d'); if (!f.off && j && j.ok && j.price != null) got(s, j.price, j.pct); };
    poll(); f.t = setInterval(poll, 60000);
    if (r && r.kind === 'crypto') { let st = { price: null, open: null }; f.s = LQ.startFeed({ sym: r.sym, vs: 'usd', kind: 'crypto', still: () => !f.off && !stopped, source: () => {}, emit: (t) => { st = LQ.applyTick(st, { ...t, at: t.at || Date.now() }); got(s, st.price, st.pct); } }); }
    return f;
  }
  askOk.addEventListener('click', async () => { try { await Notification.requestPermission(); } catch (_) {} sync(); });
  sync();
  return { stop() { stopped = true; for (const f of feeds.values()) f.stop(); feeds.clear(); }, book: () => book };
}
