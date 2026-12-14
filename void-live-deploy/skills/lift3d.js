/**
 * lift3d — stand an existing 2D game card's board in the void as a 3D board, with the rest of the card (status, buttons,
 * rules) as a separate panel beside it (skills/side-card.js). Not a skill: othello.js, tictactoe.js, mancala.js and
 * aggravation.js import it. The game keeps its rules and its 2D board exactly as they were: the 2D board just hides, and
 *  - a tap on the 3D board clicks the 2D element it names (so every rule, turn lock and Verse reply runs unchanged),
 *  - any change the game paints on the 2D board re-sends `snapshot()` to the 3D board.
 * Where WebGL can't run (or the tests switch 3D off) the miniature never loads and the card stays exactly as it was.
 *
 *   lift3d(th, stageApi, el, { kind, board, head, title, W, H, snapshot })
 *     el        the card the game built and put on the stage
 *     board     its 2D board element (hidden once 3D is up)
 *     snapshot  () -> data for skills/mini/<kind>.js; the mini calls data.onTap(selector) to press a 2D element
 */
import { grip, sideCard } from './side-card.js';
import * as guard from './guard3d.js';

const up = new Set(); // miniature keys already drawing: a re-render swaps to 3D at once instead of flashing the 2D board

// the flat board, after a 3D one crashed: say so plainly, show what broke (to pass on), and offer 3D again
function flatNote(el, kind, stageApi) {
  const c = guard.lastCrash(), n = document.createElement('div'); n.className = 'g-rules lift3d-off';
  n.style.cssText = 'margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(255,190,120,.08);border:1px solid rgba(255,190,120,.25)';
  const line = document.createElement('div'); line.textContent = 'Playing on the flat board: the 3D board stopped last time, so this one always works.';
  const detail = document.createElement('div'); detail.style.cssText = 'margin-top:4px;font-size:11px;opacity:.75;user-select:text';
  if (c) detail.textContent = 'What happened (send this to Verse’s builders): ' + [c.why, c.gpu && 'graphics: ' + c.gpu, c.ua].filter(Boolean).join(' · ');
  const again = document.createElement('button'); again.type = 'button'; again.className = 'g-btn'; again.textContent = 'Try 3D again'; again.style.marginTop = '6px';
  again.addEventListener('pointerdown', (e) => e.stopPropagation());
  again.addEventListener('click', (e) => { e.stopPropagation(); guard.retry(kind); stageApi.render && stageApi.render(); });
  n.append(line, detail, again); el.appendChild(n);
}

export function lift3d(th, stageApi, el, { kind, board, title, W, H, snapshot, label, side, skipHow, watchSide, onLift }) {
  if (!stageApi.miniature || typeof document === 'undefined') return;
  if (guard.isOff(kind)) { flatNote(el, kind, stageApi); return; } // it crashed here before: the flat board, which always works
  // every lifted board fits the screen it opens on (owner, 2026-10-11: "things should smartly try to autofit in Verse"):
  // the same proportions, narrower on a phone, and moved left if it would run off the right edge
  const vw = typeof innerWidth === 'number' ? innerWidth : 1200, fit = Math.min(1, (vw - 20) / W);
  if (fit < 1) { W = Math.max(240, Math.round(W * fit)); H = Math.round(H * fit); }
  if (Number.isFinite(th.x) && th.x + W > vw - 10) th.x = Math.max(10, vw - 10 - W);
  const key = kind + ':' + th.id;
  const view = document.createElement('div');
  view.className = kind + '-view lift3d-view';
  const shown = 'position:relative;width:100%;height:' + H + 'px';
  // on the page but invisible while it loads (a miniature off the page for ~1.5 s frees itself)
  view.style.cssText = 'position:absolute;left:0;top:0;width:' + W + 'px;height:' + H + 'px;visibility:hidden;pointer-events:none';
  view.addEventListener('pointerdown', (e) => e.stopPropagation());
  const press = (sel) => {
    let n = null;
    try { n = board.querySelector(sel); } catch (_) {}
    if (!n) return;
    if (n.click) n.click(); else n.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  };
  const data = () => ({ ...snapshot(), onTap: press });
  let mini = null, lifted = false;
  const obs = new MutationObserver(() => { if (mini) mini.update(data()); });
  function lift() {
    if (lifted) return;
    lifted = true;
    const card = document.createElement('div');
    card.className = kind + '-side';
    // everything on the card except its board moves to the separate card
    for (const n of [...el.childNodes]) if (n !== view && n !== board && !(n.contains && n.contains(board))) card.appendChild(n);
    const holder = [...el.children].find((n) => n.contains(board));
    if (holder) holder.style.display = 'none';
    el.classList.remove('game-card');
    el.classList.add('free-board');
    el.style.cssText = 'position:absolute;left:' + th.x + 'px;top:' + th.y + 'px;width:' + W + 'px;text-align:center;user-select:none;background:transparent;border:0;box-shadow:none;padding:0';
    view.style.cssText = shown;
    el.append(view, grip(title));
    if (watchSide) obs.observe(card, { subtree: true, childList: true, characterData: true }); // a game drawn on the side card (Blackjack on the card table) moves the 3D board too
    sideCard(th, stageApi, card, { boardW: W, boardH: H + 24, w: side === 'below' ? Math.min(vw - 16, 520) : 300, place: side || 'auto', skipHow: !!skipHow });
    if (onLift) onLift(card); // the game adds its own pieces to its side card (the card table's how-to follows the game on it)
  }
  el.appendChild(view);
  if (up.has(key)) lift(); // already 3D: no flash of the flat board on a re-render
  // the game repaints its 2D board after every move (its own, Verse's, a new game): follow it
  obs.observe(board, { subtree: true, childList: true, attributes: true, characterData: true });
  stageApi.miniature(view, kind, data(), { key, label: label || ('3D ' + title + ' board: tap to play; drag to look around'), maxPolar: 1.2, minPolar: 0.12 })
    .then((h) => {
      // the stage re-rendered while this board loaded (a move made before 3D was up): this card is gone and the new one
      // lifts itself, so this one must not leave its stale side card on the stage (verify on 5df007b: two side cards)
      if (!el.isConnected) { obs.disconnect(); return; }
      mini = h; up.add(key); lift(); h.update(data());
      guard.begin(kind);
      const dispose = h.dispose.bind(h); h.dispose = () => { guard.end(kind); return dispose(); };
      // the 3D board died for good (a GPU reset that didn't come back): put the game back on its flat board now
      const down = (e) => {
        if (!e.detail || !e.detail.kinds.includes(kind)) return;
        removeEventListener('void:3d-down', down);
        if (!view.isConnected) return;
        obs.disconnect(); up.delete(key); try { h.dispose(); } catch (_) {}
        stageApi.render && stageApi.render();
      };
      addEventListener('void:3d-down', down);
    })
    .catch((e) => { obs.disconnect(); up.delete(key); console.warn('[' + kind + '] 3D unavailable, flat board', e); });
}
