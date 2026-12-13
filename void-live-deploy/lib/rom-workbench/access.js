// verse-rom-workbench: who gets the full Real-Life and Claymation shaders. MultiVerse members and the owner get the whole screen;
// everyone else gets the free preview (the right half). Same check as offers/offer.js: the owner's mark, or a signed-in paid member.
export const GATED = ['real-life', 'real-life-lite', 'claymation'];
export const OWNER_KEY = 'a2m.void.owner.v1', ME_KEY = 'a2m.void.me.v1';
export const isGated = (id) => GATED.includes(id);

export async function hasMultiVerse(storage = globalThis.localStorage, fetchFn = globalThis.fetch) {
  const kept = (k) => { try { return storage.getItem(k) || ''; } catch (e) { return ''; } };
  if (kept(OWNER_KEY)) return true;
  let me = null;
  try { me = JSON.parse(kept(ME_KEY) || 'null'); } catch (e) { me = null; }
  if (!(me && me.token)) return false;
  try {
    const r = await fetchFn('/api/members', { headers: { authorization: 'Bearer ' + me.token }, cache: 'no-store' });
    if (!r.ok) return false;
    const j = await r.json();
    return !!(j && j.signedIn && j.tier === 'paid');
  } catch (e) { return false; }
}

// the left edge of the processed picture: 0 is the whole screen. A gated shader without MultiVerse shows its right half; compare shows the right half for anyone.
export function cutFor({ shader, member, compare }) {
  if (isGated(shader) && !member) return 0.5;
  return compare ? 0.5 : 0;
}
