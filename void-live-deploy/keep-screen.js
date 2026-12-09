// Keep the screen awake while Verse is generating, running a task, or playing a game.
// Screen Wake Lock only. A manual lock or sleep still works. The choice is a2m.void.awake.v1.
import { AWAKE_KEY, wantAwake, busyOf, shouldHold, readFlags } from './lib/screen-awake.js';

export function mountScreenAwake(doc, nav = navigator) {
  const supported = !!(nav && nav.wakeLock && typeof nav.wakeLock.request === 'function');
  if (!supported || !doc || !doc.body || doc.getElementById('verse-awake')) return { stop() {} };
  let want = true;
  try { want = wantAwake(localStorage.getItem(AWAKE_KEY)); } catch (_) {}
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.id = 'verse-awake';
  btn.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;font:13px system-ui,sans-serif;padding:6px 10px;min-height:36px;border-radius:999px;border:1px solid #7aa7ff;background:#151a33;color:#e8e6f5;cursor:pointer';
  const paint = () => { btn.textContent = want ? 'Keep screen awake' : 'Screen may sleep'; btn.setAttribute('aria-pressed', want ? 'true' : 'false'); };
  paint();
  doc.body.appendChild(btn);
  let lock = null;
  const flags = () => {
    const base = readFlags({
      className: doc.documentElement.className,
      path: (typeof location !== 'undefined' && location.pathname) || '',
      working: !!doc.querySelector('.vc-working'),
      task: !!doc.querySelector('.st.running, .st.queued'),
    });
    // a game on the stage counts as busy without editing the home page
    if (doc.querySelector('.side-card, .thing canvas')) base.playing = true;
    return base;
  };
  const sync = async () => {
    const hold = shouldHold({ supported: true, want, busy: busyOf(flags()), hidden: doc.hidden });
    if (!hold) {
      const cur = lock; lock = null;
      if (cur) { try { await cur.release(); } catch (_) {} }
      return;
    }
    if (lock) return;
    try { lock = await nav.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    catch (_) { lock = null; }
  };
  btn.addEventListener('click', () => {
    want = !want;
    try { localStorage.setItem(AWAKE_KEY, want ? '1' : '0'); } catch (_) {}
    paint();
    sync();
  });
  const Watch = globalThis.MutationObserver || class { observe() {} disconnect() {} };
  const mo = new Watch(() => { sync(); });
  mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
  mo.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  doc.addEventListener('visibilitychange', () => { sync(); });
  sync();
  return { stop() { mo.disconnect(); if (lock) { lock.release().catch(() => {}); lock = null; } btn.remove(); } };
}

if (typeof document !== 'undefined' && document.body) mountScreenAwake(document);
