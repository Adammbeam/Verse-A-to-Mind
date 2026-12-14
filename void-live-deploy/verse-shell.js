// The app shell on every Verse page that links it: the nav's current page, the command palette (Ctrl+K or ⌘K),
// speculation-rules prefetch, and a short haptic tick on a tap. The home page draws no chrome at all (owner, 2026-11-04).
// Team keeps its own Ctrl+K (the channel jump). Drawing is here; the wording is lib/verse-shell.js.
import { NAV, currentNav, commands, filterCommands, speculationRules, dressPath, revealScroll } from './lib/verse-shell.js';

export const NAV_FADE = 20;
export const NAV_LINK_PAD = 12;

const num = (v, d = 0) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : d;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function linkItems(items) {
  return (Array.isArray(items) ? items : []).map((it) => {
    const left = num(it && it.left);
    const right = Math.max(left, num(it && it.right, left));
    return { left, right };
  });
}

export function scrollBehavior(reduced) {
  return reduced ? 'auto' : 'smooth';
}

export function fadeEdges({ scrollLeft = 0, clientWidth = 0, scrollWidth = 0 } = {}) {
  const width = Math.max(0, num(clientWidth));
  const max = Math.max(0, num(scrollWidth) - width);
  const s = clamp(num(scrollLeft), 0, max);
  const eps = 1;
  return { scrollLeft: s, max, moreLeft: s > eps, moreRight: max - s > eps };
}

export function restingScroll({
  scrollLeft = 0,
  clientWidth = 0,
  scrollWidth = 0,
  items = [],
  current = -1,
  fade = NAV_FADE,
} = {}) {
  const fadePx = Math.max(0, num(fade, NAV_FADE));
  const width = Math.max(0, num(clientWidth));
  const list = linkItems(items);
  const content = Math.max(num(scrollWidth), list.length ? list[list.length - 1].right : 0, width);
  const max = Math.max(0, content - width);
  if (width <= 0) return clamp(num(scrollLeft), 0, max);

  const cur = current >= 0 && current < list.length ? list[current] : null;
  let want = clamp(num(scrollLeft), 0, max);
  if (cur) {
    if (cur.left < want) want = cur.left;
    if (cur.right > want + width) want = cur.right - width;
    want = clamp(want, 0, max);
  }

  const shows = (s) => !cur || (cur.left >= s - 0.5 && cur.right <= s + width + 0.5);
  const aligned = (s) => {
    if (s <= 0.5) return true;
    const edge = s + fadePx;
    return list.some((it) => Math.abs(it.left - edge) <= 0.5 || Math.abs(it.left - s) <= 0.5);
  };
  const clean = (s) => {
    const moreL = s > 1;
    const moreR = max - s > 1;
    const oL = s + (moreL ? fadePx : 0);
    const oR = s + width - (moreR ? fadePx : 0);
    const vR = s + width;
    for (const it of list) {
      const tL = it.left + NAV_LINK_PAD;
      const tR = it.right - NAV_LINK_PAD;
      if (tR <= s + 0.5 || tL >= vR - 0.5) continue;
      if (tL >= oL - 0.5 && tR <= oR + 0.5) continue;
      const visL = Math.max(tL, s);
      const visR = Math.min(tR, vR);
      if (visR > oL + 0.5 && visL < oR - 0.5) return false;
    }
    return true;
  };
  const snaps = [0, max];
  for (const it of list) {
    snaps.push(clamp(it.left - fadePx, 0, max));
    snaps.push(clamp(it.left, 0, max));
  }
  const ranked = [];
  for (const raw of snaps) {
    const s = clamp(raw, 0, max);
    if (!shows(s)) continue;
    const flush = s <= 0.5 || list.some((it) => Math.abs(it.left - s) <= 0.5);
    ranked.push({ s, aligned: aligned(s), flush, clean: clean(s), dist: Math.abs(s - want) });
  }
  const alignedRows = ranked.filter((row) => row.aligned);
  const base = alignedRows.length ? alignedRows : ranked;
  const pool = base.some((row) => row.clean) ? base.filter((row) => row.clean) : base;
  if (!pool.length) return want;
  pool.sort((a, b) => (b.flush - a.flush) || a.dist - b.dist || a.s - b.s);
  return pool[0].s;
}

export function edgeMask({
  scrollLeft = 0,
  clientWidth = 0,
  scrollWidth = 0,
  items = [],
  fade = NAV_FADE,
  pad = NAV_LINK_PAD,
} = {}) {
  const fadePx = Math.max(0, num(fade, NAV_FADE));
  const padPx = Math.max(0, num(pad, NAV_LINK_PAD));
  const width = Math.max(0, num(clientWidth));
  const list = linkItems(items);
  const edges = fadeEdges({ scrollLeft, clientWidth: width, scrollWidth });
  let cutLeft = 0;
  let cutRight = 0;
  let softLeft = 0;
  let softRight = 0;
  const s = edges.scrollLeft;
  if (edges.moreLeft) {
    const partial = list.find((it) => (it.left + padPx) < s - 0.5 && (it.right - padPx) > s + 0.5);
    if (partial) {
      const lead = Math.min(fadePx, Math.max(0, partial.right - s));
      cutLeft = Math.max(0, partial.right - lead - s);
      softLeft = lead;
    } else softLeft = fadePx;
  }
  if (edges.moreRight && width > 0) {
    const viewR = s + width;
    const partial = list.find((it) => (it.left + padPx) < viewR - 0.5 && (it.right - padPx) > viewR + 0.5);
    if (partial) {
      const lead = Math.min(fadePx, Math.max(0, viewR - partial.left));
      cutRight = Math.max(0, viewR - (partial.left + lead));
      softRight = lead;
    } else softRight = fadePx;
  }
  return {
    moreLeft: edges.moreLeft,
    moreRight: edges.moreRight,
    cutLeft,
    cutRight,
    softLeft,
    softRight,
  };
}

const PHONE_NAV_CSS = `
#verse-nav .vs-brand, #verse-nav .vs-k { flex: none; }
#verse-nav .vs-links {
  --vs-fade: ${NAV_FADE}px;
  --vs-cut-left: 0px;
  --vs-cut-right: 0px;
  --vs-soft-left: 0px;
  --vs-soft-right: 0px;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
  scroll-padding-inline: var(--vs-fade);
  overscroll-behavior-x: contain;
}
#verse-nav .vs-links::-webkit-scrollbar { display: none; height: 0; width: 0; }
#verse-nav .vs-links a { scroll-snap-align: start; }
#verse-nav .vs-links.vs-more-left, #verse-nav .vs-links.vs-more-right {
  -webkit-mask-image: linear-gradient(to right, transparent 0, transparent var(--vs-cut-left), #000 calc(var(--vs-cut-left) + var(--vs-soft-left)), #000 calc(100% - var(--vs-cut-right) - var(--vs-soft-right)), transparent calc(100% - var(--vs-cut-right)), transparent 100%);
  mask-image: linear-gradient(to right, transparent 0, transparent var(--vs-cut-left), #000 calc(var(--vs-cut-left) + var(--vs-soft-left)), #000 calc(100% - var(--vs-cut-right) - var(--vs-soft-right)), transparent calc(100% - var(--vs-cut-right)), transparent 100%);
}
#verse-nav .vs-menu { display: none; }
/* a laptop (721-1439 px): the links lose their wide minimum so all of them fit, and ⌘K keeps clear space beside the last one */
@media (min-width: 721px) and (max-width: 1439px) {
  #verse-nav .vs-links a { min-width: 0; padding: 0 9px; }
  #verse-nav .vs-k { margin-left: 10px; }
}
/* a small laptop (721-1199 px): tighter still, so Contribute ends before ⌘K instead of fading under it */
@media (min-width: 721px) and (max-width: 1199px) {
  #verse-nav .vs-links a { padding: 0 6px; font-size: 13px; }
}
@media (max-width: 720px) {
  #verse-nav.vs-app { position: relative; gap: 8px; flex-wrap: wrap; min-height: 48px; }
  #verse-nav .vs-menu { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; min-width: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,.24); background: transparent; color: inherit; font: inherit; cursor: pointer; }
  #verse-nav .vs-links { display: none; position: absolute; top: 100%; left: 0; right: 0; z-index: 40; margin: 0; padding: 8px; background: #0c0c14; flex-wrap: wrap; gap: 8px; max-height: 70vh; overflow: auto; }
  #verse-nav .vs-links.vs-open { display: flex; }
  #verse-nav .vs-links a { min-height: 44px; min-width: 44px; padding: 0 14px; }
}
@media (max-width: 720px) and (prefers-reduced-motion: reduce) {
  #verse-nav .vs-links { scroll-behavior: auto; }
}
`;

function ensurePhoneNavStyle() {
  if (document.getElementById('vs-nav-phone')) return;
  const style = document.createElement('style');
  style.id = 'vs-nav-phone';
  style.textContent = PHONE_NAV_CSS;
  (document.head || document.documentElement).appendChild(style);
}

function ensureChrome() {
  if (!dressPath(location.pathname) || document.getElementById('verse-nav')) return;
  // the home page is the word and the input, nothing else (owner, 2026-11-04: "the words do not belong on verse homepage").
  // The pages it used to list are still on ⌘K (commands()), and a page is never left without a way back.
  if (location.pathname === '/') return;
  ensurePhoneNavStyle();
  const header = document.createElement('header');
  header.className = 'vs-chrome';
  const nav = document.createElement('nav');
  nav.id = 'verse-nav';
  nav.className = 'vs-app';
  nav.setAttribute('aria-label', 'Verse');
  const brand = document.createElement('a');
  brand.className = 'vs-brand';
  brand.href = '/';
  brand.textContent = 'Verse';
  const links = document.createElement('div');
  links.id = 'verse-links';
  links.className = 'vs-links';
  // the bar scrolls sideways on its own even before /verse.css has loaded, so a phone page never gets wider than the screen
  links.style.cssText = 'flex:1;min-width:0;overflow-x:auto;scrollbar-width:none;scroll-snap-type:none';
  for (const item of NAV) {
    const a = document.createElement('a');
    a.href = item.href;
    a.textContent = item.label;
    links.append(a);
  }
  const k = document.createElement('button');
  k.type = 'button';
  k.className = 'vs-k';
  k.setAttribute('aria-label', 'Commands ⌘K');
  k.setAttribute('aria-keyshortcuts', 'Control+K Meta+K');
  const shown = document.createElement('span');
  shown.setAttribute('aria-hidden', 'true');
  shown.textContent = '⌘K';
  k.append(shown);
  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'vs-menu';
  menu.textContent = 'Menu';
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-controls', 'verse-links');
  menu.addEventListener('click', () => {
    const open = links.classList.toggle('vs-open');
    menu.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu.textContent = open ? 'Close' : 'Menu';
  });
  nav.append(brand, menu, links, k);
  header.append(nav);
  document.body.prepend(header);
  // the one quiet link to Verse's own log (/log/): what it did and when lives there and nowhere else
  if (!document.getElementById('verse-foot')) {
    const foot = document.createElement('footer');
    foot.id = 'verse-foot';
    foot.style.cssText = 'margin:32px auto 16px;text-align:center;font-size:12px;opacity:.6';
    const log = document.createElement('a');
    log.href = '/log/';
    log.textContent = 'Log';
    foot.append(log);
    document.body.append(foot);
  }
  watchLinks(links);
}

const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };

function linkBoxes(bar) {
  const origin = bar.getBoundingClientRect().left;
  const x = bar.scrollLeft;
  const items = [];
  let index = -1;
  let i = 0;
  for (const a of bar.querySelectorAll('a')) {
    const rect = a.getBoundingClientRect();
    const left = rect.left - origin + x;
    items.push({ left, right: left + rect.width });
    if (a.getAttribute('aria-current') === 'page') index = i;
    i += 1;
  }
  return { items, index };
}

function paintEdges(bar, items) {
  const mask = edgeMask({
    scrollLeft: bar.scrollLeft,
    clientWidth: bar.clientWidth,
    scrollWidth: bar.scrollWidth,
    items,
  });
  bar.classList.toggle('vs-more-left', mask.moreLeft);
  bar.classList.toggle('vs-more-right', mask.moreRight);
  bar.style.setProperty('--vs-cut-left', mask.cutLeft + 'px');
  bar.style.setProperty('--vs-cut-right', mask.cutRight + 'px');
  bar.style.setProperty('--vs-soft-left', mask.softLeft + 'px');
  bar.style.setProperty('--vs-soft-right', mask.softRight + 'px');
}

function settleLinks(bar, behavior) {
  if (!bar) return;
  const { items, index } = linkBoxes(bar);
  const next = restingScroll({
    scrollLeft: bar.scrollLeft,
    clientWidth: bar.clientWidth,
    scrollWidth: bar.scrollWidth,
    items,
    current: index,
  });
  const how = behavior === 'smooth' && scrollBehavior(reduce()) === 'smooth' ? 'smooth' : 'auto';
  if (Math.abs(next - bar.scrollLeft) > 0.5) {
    bar.style.scrollSnapType = 'none';
    if (typeof bar.scrollTo === 'function') bar.scrollTo({ left: next, behavior: how });
    else bar.scrollLeft = next;
  }
  paintEdges(bar, items);
}

function watchLinks(bar) {
  if (!bar || bar.dataset.vsNavWatch === '1') return;
  bar.dataset.vsNavWatch = '1';
  bar.addEventListener('scroll', () => paintEdges(bar, linkBoxes(bar).items), { passive: true });
  bar.addEventListener('pointerdown', () => { bar.style.scrollSnapType = ''; }, { passive: true });
  bar.addEventListener('scrollend', () => settleLinks(bar, 'auto'), { passive: true });
}

function markCurrent() {
  const cur = currentNav(location.pathname);
  let current = null;
  for (const a of document.querySelectorAll('#verse-nav .vs-links a')) {
    if (cur && a.getAttribute('href') === cur.href) { a.setAttribute('aria-current', 'page'); current = a; }
    else a.removeAttribute('aria-current');
  }
  const bar = document.querySelector('#verse-nav .vs-links');
  if (!bar) return;
  watchLinks(bar);
  if (current) {
    const box = bar.getBoundingClientRect(), r = current.getBoundingClientRect();
    const revealed = revealScroll({ scrollLeft: bar.scrollLeft, clientWidth: bar.clientWidth, itemLeft: r.left - box.left, itemRight: r.right - box.left });
    if (Math.abs(revealed - bar.scrollLeft) > 0.5) bar.scrollLeft = revealed;
  }
  settleLinks(bar, 'auto');
  requestAnimationFrame(() => {
    const again = document.querySelector('#verse-nav .vs-links');
    if (again) settleLinks(again, 'auto');
  });
}

function tick() {
  if (reduce()) return;
  try { if (navigator.vibrate) navigator.vibrate(8); } catch (_) {}
}

function armSpeculation() {
  if (document.querySelector('script[type="speculationrules"]')) return;
  const s = document.createElement('script');
  s.type = 'speculationrules';
  s.textContent = JSON.stringify(speculationRules(NAV));
  document.head.appendChild(s);
}

function palette() {
  if (document.getElementById('verse-palette')) return document.getElementById('verse-palette');
  const dlg = document.createElement('dialog');
  dlg.id = 'verse-palette';
  dlg.className = 'vs-pal';
  dlg.setAttribute('aria-label', 'Commands');
  const form = document.createElement('form');
  form.method = 'dialog';
  const input = document.createElement('input');
  input.type = 'text';
  input.setAttribute('aria-label', 'Command');
  input.setAttribute('aria-controls', 'verse-palette-list');
  input.setAttribute('aria-autocomplete', 'list');
  input.placeholder = 'Jump to…';
  input.autocomplete = 'off';
  const list = document.createElement('ul');
  list.id = 'verse-palette-list';
  list.setAttribute('role', 'listbox');
  form.append(input, list);
  dlg.append(form);
  document.body.append(dlg);

  let items = commands(location.pathname);
  let sel = 0;
  const draw = () => {
    items = filterCommands(commands(location.pathname), input.value);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.replaceChildren();
    items.forEach((item, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.id = 'verse-cmd-' + i;
      b.setAttribute('aria-selected', i === sel ? 'true' : 'false');
      b.textContent = item.label;
      b.addEventListener('click', () => go(item));
      li.append(b);
      list.append(li);
    });
    input.setAttribute('aria-activedescendant', items.length ? 'verse-cmd-' + sel : '');
  };
  const go = (item) => {
    if (!item) return;
    dlg.close();
    tick();
    if (item.href === '#ask') {
      const ask = document.getElementById('input');
      if (ask) { ask.focus(); ask.select(); }
      return;
    }
    location.href = item.href;
  };
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      draw();
    } else if (e.key === 'Enter') { e.preventDefault(); go(items[sel]); }
  });
  dlg.addEventListener('close', () => { input.value = ''; });
  dlg._open = () => { sel = 0; input.value = ''; draw(); dlg.showModal(); input.focus(); };
  return dlg;
}

function openPalette() {
  const dlg = palette();
  if (typeof dlg._open === 'function') dlg._open();
}

function onKey(e) {
  if (location.pathname === '/team' || location.pathname.startsWith('/team/')) return;
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    openPalette();
  }
}

function homeUpdates() {
  if (location.pathname !== '/') return;
  let on = false;
  try { on = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches || matchMedia('(display-mode: window-controls-overlay)').matches; } catch (_) { on = false; }
  if (!on || document.getElementById('verse-updates')) return;
  const a = document.createElement('a');
  a.id = 'verse-updates';
  a.href = '/updates/';
  a.textContent = 'Updates';
  a.style.cssText = 'position:fixed;top:max(12px, env(safe-area-inset-top));right:12px;z-index:4;color:#cfcfcf;font:600 14px/1 system-ui,sans-serif;text-decoration:none;padding:14px 16px';
  (document.body || document.documentElement).append(a);
}

if (typeof document !== 'undefined') {
  ensureChrome();
  homeUpdates();
  markCurrent();
  addEventListener('resize', markCurrent);
  addEventListener('load', markCurrent);
  requestAnimationFrame(markCurrent);
  armSpeculation();
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', (e) => {
    const t = e.target && e.target.closest && e.target.closest('#go, #mic, .vs-links a, .vs-k, .vs-brand');
    if (t) tick();
  }, { passive: true });
  const k = document.querySelector('.vs-k');
  if (k) k.addEventListener('click', () => {
    if (location.pathname === '/team' || location.pathname.startsWith('/team/')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
      return;
    }
    openPalette();
  });
}
