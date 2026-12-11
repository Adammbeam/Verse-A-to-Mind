// Keep the screen awake while Verse is generating, running a task, or playing a game.
// Screen Wake Lock only. A manual lock or sleep still works. The choice is a2m.void.awake.v1.
import { AWAKE_KEY, wantAwake, busyOf, shouldHold, readFlags } from './screen-awake.js';

export function mountScreenAwake(doc, nav = navigator) {
  const supported = !!(nav && nav.wakeLock && typeof nav.wakeLock.request === 'function');
  if (!supported || !doc || !doc.body) return { stop() {} };
  let want = true;
  try { want = wantAwake(localStorage.getItem(AWAKE_KEY)); } catch (_) {}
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
  const setWant = (next) => {
    want = !!next;
    try { localStorage.setItem(AWAKE_KEY, want ? '1' : '0'); } catch (_) {}
    sync();
  };
  const onCmd = (e) => {
    const mode = e && e.detail;
    if (mode === 'on') setWant(true);
    else if (mode === 'off') setWant(false);
    else if (mode === 'toggle') setWant(!want);
  };
  let timer = null;
  const scheduleSync = () => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; sync(); }, 100);
  };
  doc.addEventListener('verse:screen-awake', onCmd);
  const Watch = globalThis.MutationObserver || class { observe() {} disconnect() {} };
  const mo = new Watch(() => { scheduleSync(); });
  mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
  mo.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  doc.addEventListener('visibilitychange', () => { sync(); });
  sync();
  return { stop() { if (timer) { clearTimeout(timer); timer = null; } mo.disconnect(); doc.removeEventListener('verse:screen-awake', onCmd); if (lock) { lock.release().catch(() => {}); lock = null; } } };
}

if (typeof document !== 'undefined' && document.body) mountScreenAwake(document);
