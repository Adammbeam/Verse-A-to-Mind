// When the screen wake lock should be held. Default on, remembered by the page. Pure.
export const AWAKE_KEY = 'a2m.void.awake.v1';

/** missing storage means on. '0' is off. Pure. */
export function wantAwake(stored) {
  if (stored == null || stored === '') return true;
  return stored === '1';
}

/** generating, a running task, a working card, or a game. Pure. */
export function busyOf({ thinking = false, working = false, task = false, playing = false } = {}) {
  return !!(thinking || working || task || playing);
}

/** hold only while the choice is on, the page is visible, and Verse is busy. Pure. */
export function shouldHold({ supported = true, want = true, busy = false, hidden = false } = {}) {
  return !!(supported && want && busy && !hidden);
}

export function readFlags({ className = '', path = '', working = false, task = false } = {}) {
  const names = String(className || '').split(/\s+/);
  return {
    thinking: names.includes('void-thinking'),
    working: !!working,
    task: !!task,
    playing: names.includes('verse-playing') || String(path || '').startsWith('/games/'),
  };
}
