// Modes on the page that already covers the job. Each one says only what it does.
// /notes/?mode=relationship          a dated log kept on this device
// /notes/?mode=devotion              one line kept on this device for one person
// /photos/exif/?mode=provenance      a list you type of who held a work (also /photos/?tab=info)
// /weather/?mode=hvac                a suggestion from the forecast temperature on the page
// Nothing is uploaded. A paid product is linked once, in one honest line.

export const PRODUCT = { name: 'MultiVerse ($49 a month)', url: 'https://moonbeam846.gumroad.com/l/yinmj' }; // One honest line for the buyer
const KEY = { relationship: 'a2m.void.rel-log', devotion: 'a2m.void.devotion', provenance: 'a2m.void.provenance', hvac: 'a2m.void.hvac-set' };

/** which mode this address is, or ''. Pure. */
export function modeOf(pathname, search) {
  const p = String(pathname || ''), q = String(search || '');
  const mode = (q.startsWith('?') ? new URLSearchParams(q.slice(1)) : new URLSearchParams(q)).get('mode') || '';
  if (p.startsWith('/notes') && (mode === 'relationship' || mode === 'devotion')) return mode;
  const photos = p === '/photos' || p === '/photos/' || p.startsWith('/photos/exif') || p.startsWith('/photos/details');
  if (photos && mode === 'provenance') return mode;
  if (p.startsWith('/weather') && mode === 'hvac') return mode;
  return '';
}

/** which page gets the plain mode links, or ''. Pure. A mode address shows its panel instead. */
export function linkKey(pathname, search) {
  const p = String(pathname || '');
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  if (modeOf(p, search)) return '';
  if (p.startsWith('/notes')) return '/notes';
  if (p.startsWith('/weather')) return '/weather';
  if (p.startsWith('/photos/exif') || p.startsWith('/photos/details')) return '/photos';
  if ((p === '/photos' || p === '/photos/') && params.get('tab') === 'info') return '/photos';
  return '';
}

/** where the extra block goes: with the related links, never above the page heading. Pure. */
export function modeSlot(ids) {
  const has = (id) => Array.isArray(ids) && ids.includes(id);
  if (has('related')) return 'before-related';
  if (has('footer')) return 'before-footer';
  return 'end-of-main';
}

/** a saved heat target in °C, or 20 when nothing usable was kept. Pure. 0 is not a saved target. */
export function savedSetpoint(raw) {
  const n = typeof raw === 'number' ? raw : NaN;
  return n >= 10 && n <= 35 ? n : 20;
}

/** the heat to set from a Celsius reading and a chosen setpoint. Pure. No forecast: no temperature is stated. */
export function heatAdvice(tempC, setC) {
  const set = savedSetpoint(typeof setC === 'number' ? setC : NaN);
  if (!Number.isFinite(tempC)) return 'Look up a place. This compares your target with the forecast on this page. It does not change a heater.';
  if (tempC < set - 1) return 'It is ' + tempC + '°C. Set the heat to ' + set + '°C.';
  if (tempC > set + 1) return 'It is ' + tempC + '°C. Leave the heat off. It is already above ' + set + '°C.';
  return 'It is ' + tempC + '°C, close to ' + set + '°C. Leave the heat where it is.';
}

/** Celsius from the weather page's "N °F / M °C" line, or null. Pure. */
export function celsiusOf(text) {
  const m = /(-?\d+)\s*°C/.exec(String(text || ''));
  return m ? Number(m[1]) : null;
}

export const LINKS = {
  '/notes': [['?mode=relationship', 'Relationship history'], ['?mode=devotion', 'Daily note for someone']],
  '/photos': [['/photos/?tab=info&mode=provenance', 'Who held this work']],
  '/weather': [['?mode=hvac', 'Set the heat']],
};

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const STYLE = '#watched-mode{margin:16px 0;padding:12px 14px;border:1px solid var(--line,#2c2938);border-radius:14px}'
  + '#watched-mode h2{font-size:18px;margin:0 0 8px;font-weight:600;letter-spacing:0;text-transform:none;color:inherit;text-align:left}'
  + '#watched-mode p{margin:0 0 8px}#watched-mode p:empty{display:none}'
  + '#watched-mode form{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:0 0 8px}'
  + '#watched-mode label{display:flex;flex-direction:column;gap:4px;font-size:14px;color:var(--soft,inherit);flex:1 1 140px}'
  + '#watched-mode input{font:inherit;font-size:16px;color:var(--ink,#ecebf5);background:var(--box,#14121c);border:1px solid var(--line,#2c2938);border-radius:10px;padding:8px 10px;min-height:40px;box-sizing:border-box;width:100%;color-scheme:dark}'
  + '#watched-mode input:focus{outline:2px solid var(--accent,#a58bff);outline-offset:1px;border-color:var(--accent,#a58bff)}'
  + '#watched-mode button{font:inherit;border:1px solid var(--accent,#a58bff);border-radius:999px;padding:7px 16px;min-height:40px;background:var(--accent,#a58bff);color:var(--on-accent,#15131c);cursor:pointer}'
  + '#watched-links{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0;font-size:14px}'
  + '#watched-links a{display:inline-flex;align-items:center;min-height:40px;padding:4px 12px;border:1px solid var(--line,#2c2938);border-radius:999px;color:inherit;text-decoration:none}';

function ensureStyle() {
  if (document.getElementById('watched-mode-style')) return;
  const style = document.createElement('style');
  style.id = 'watched-mode-style';
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function place(node) {
  const main = document.querySelector('main');
  if (!main || !node) return null;
  ensureStyle();
  const related = main.querySelector('#related');
  const foot = main.querySelector('footer');
  const slot = modeSlot([related && 'related', foot && 'footer'].filter(Boolean));
  if (slot === 'before-related') related.parentElement.insertBefore(node, related);
  else if (slot === 'before-footer') foot.parentElement.insertBefore(node, foot);
  else main.appendChild(node);
  return node;
}

function panel(title, body) {
  const s = document.createElement('section');
  s.id = 'watched-mode';
  s.innerHTML = '<h2>' + esc(title) + '</h2>' + body
    + '<p class="note">Kept on this device. <a href="' + PRODUCT.url + '">' + esc(PRODUCT.name) + '</a> is the paid Verse for the next tool you need.</p>';
  return place(s);
}

function rows(list) {
  return '<ul>' + list.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>';
}

function relationship() {
  const log = Array.isArray(read(KEY.relationship)) ? read(KEY.relationship) : [];
  const s = panel('Relationship history', '<p>A dated log kept on this device of what happened with someone.</p><form id="wm-rel"><label>Who <input name="who" required maxlength="80"></label> <label>When <input name="when" type="date" required></label> <label>What happened <input name="what" required maxlength="240"></label> <button type="submit" class="go">Add</button></form><div id="wm-list">' + rows(log.map((r) => r.when + ' · ' + r.who + ' · ' + r.what)) + '</div>');
  if (!s) return;
  s.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), row = { who: String(f.get('who') || '').trim(), when: String(f.get('when') || ''), what: String(f.get('what') || '').trim() };
    if (!row.who || !row.when || !row.what) return;
    const next = [row, ...log].slice(0, 200);
    write(KEY.relationship, next);
    s.querySelector('#wm-list').innerHTML = rows(next.map((r) => r.when + ' · ' + r.who + ' · ' + r.what));
    e.target.reset();
  });
}

function devotion() {
  const saved = read(KEY.devotion) || { who: '', line: '' };
  const s = panel('Daily note for someone', '<p>One line kept on this device for one person. It is not sent anywhere.</p><form id="wm-dev"><label>Who <input name="who" required maxlength="80" value="' + esc(saved.who) + '"></label> <label>Today\'s line <input name="line" required maxlength="240" value="' + esc(saved.line) + '"></label> <button type="submit" class="go">Keep</button></form><p id="wm-kept">' + (saved.line ? esc(saved.who) + ': ' + esc(saved.line) : '') + '</p>');
  if (!s) return;
  s.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), row = { who: String(f.get('who') || '').trim(), line: String(f.get('line') || '').trim() };
    if (!row.who || !row.line) return;
    write(KEY.devotion, row);
    s.querySelector('#wm-kept').textContent = row.who + ': ' + row.line;
  });
}

function provenance() {
  const log = Array.isArray(read(KEY.provenance)) ? read(KEY.provenance) : [];
  const s = panel('Who held this work', '<p>A list you type here of who held a work, and when. It stays on this device and does not look anything up. The photo checker still reads the camera, the software and the time in the file.</p><form id="wm-prov"><label>Work <input name="work" required maxlength="120"></label> <label>Held by <input name="who" required maxlength="80"></label> <label>From <input name="from" required maxlength="12"></label> <label>Until <input name="until" maxlength="12"></label> <button type="submit" class="go">Add</button></form><div id="wm-list">' + rows(log.map((r) => r.work + ' · ' + r.who + ' · ' + r.from + (r.until ? '–' + r.until : ''))) + '</div>');
  if (!s) return;
  s.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), row = { work: String(f.get('work') || '').trim(), who: String(f.get('who') || '').trim(), from: String(f.get('from') || '').trim(), until: String(f.get('until') || '').trim() };
    if (!row.work || !row.who || !row.from) return;
    const next = [row, ...log].slice(0, 200);
    write(KEY.provenance, next);
    s.querySelector('#wm-list').innerHTML = rows(next.map((r) => r.work + ' · ' + r.who + ' · ' + r.from + (r.until ? '–' + r.until : '')));
    e.target.reset();
  });
}

function hvac() {
  const setC = savedSetpoint(read(KEY.hvac));
  const s = panel('What to set the heat to', '<p>Compares a target you choose with the temperature on this page and suggests what to set. It does not control a heater or any other device.</p><form id="wm-hvac"><label>Target (°C) <input type="number" step="0.5" name="set" min="10" max="35" required value="' + setC + '"></label> <button type="submit" class="go">Show the suggestion</button></form><p id="wm-hvac-line"></p>');
  if (!s) return;
  const say = () => {
    const n = Number(s.querySelector('input').value);
    const tEl = document.getElementById('temp');
    const temp = tEl ? celsiusOf(tEl.textContent) : null;
    const line = s.querySelector('#wm-hvac-line');
    line.textContent = Number.isFinite(temp) && n >= 10 && n <= 35 ? heatAdvice(temp, n) : '';
  };
  say();
  const temp = document.getElementById('temp');
  if (temp && typeof MutationObserver === 'function') new MutationObserver(say).observe(temp, { childList: true, characterData: true, subtree: true });
  s.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const n = Number(new FormData(e.target).get('set')); if (!Number.isFinite(n)) return; write(KEY.hvac, n); say(); });
}

function linksFor(pathname, search) {
  const hit = linkKey(pathname, search);
  if (!hit) return;
  const nav = document.createElement('nav');
  nav.id = 'watched-links';
  nav.setAttribute('aria-label', 'More on this page');
  for (const [href, name] of LINKS[hit]) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = name;
    nav.appendChild(a);
  }
  place(nav);
}

const RUN = { relationship, devotion, provenance, hvac };
if (typeof document !== 'undefined') {
  const mode = modeOf(location.pathname, location.search);
  if (mode && RUN[mode]) RUN[mode]();
  else linksFor(location.pathname, location.search);
}
