/**
 * instant-game skill — "make a game", "make me a game", "build a game": mounts an immediately playable
 * HTML5 canvas arcade mini-game (Star Catcher) right on the stage instead of returning raw code or text.
 * Contract: { name, examples, nearMisses, match(lower, text), run(text, api) }
 */
const NOT_GAME_MAKE = /\b(?:plan|plans|theory|how\s+to|tutorial|board\s+game|video\s+about|engine|code\s+tutorial|chess|checkers|poker|uno)\b/i;
const MAKE_GAME_RE = /^(?:please\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:(?:make|build|create|give|generate|invent|design|write)\s+(?:me\s+)?)(?:a\s+|an\s+|one\s+)?(?:(?:new|quick|small|fun|simple|mini|playable|little|arcade)\s+)*game(?:\s+(?:to\s+play|for\s+me|right\s+now|now|here))?$/i;

/** true when the ask wants a game built/played immediately, not a how-to or named board game. Pure. */
export function instantGameOf(text) {
  const t = String(text || '').trim().replace(/[?!.]+$/, '').replace(/\s+/g, ' ');
  if (!t || t.length > 80 || NOT_GAME_MAKE.test(t)) return false;
  return MAKE_GAME_RE.test(t);
}

function mountGame(el, api) {
  el.dataset.noForge = '1';
  el.dataset.cardPlain = '1';
  el.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">'
    + '<div><h2 style="margin:0;font-size:20px">Star Catcher</h2><div class="sub ig-hud">Score 0 · Lives 3 · Best 0</div></div>'
    + '<button type="button" class="ig-reset" style="padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:transparent;color:inherit;cursor:pointer">Restart</button></div>'
    + '<canvas class="ig-cv" width="420" height="320" tabindex="0" aria-label="Star Catcher game: move pointer or A/D/arrows to catch gold stars and dodge red meteors" '
    + 'style="display:block;width:100%;max-width:440px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:#070611;touch-action:none"></canvas>'
    + '<p class="sub" style="margin:8px 0 0">Move pointer, drag, or use Left/Right arrows. More: <a href="/games/comet-chase/?mode=dash">Comet Chase Dash</a> · <a href="/arcade/">All 38 games</a></p>';

  const cv = el.querySelector && el.querySelector('.ig-cv');
  const hud = el.querySelector && el.querySelector('.ig-hud');
  const rst = el.querySelector && el.querySelector('.ig-reset');
  const g = cv && cv.getContext ? cv.getContext('2d') : null;
  if (!g) return;

  let px = 210, score = 0, best = 0, lives = 3, over = false, tick = 0, raf = 0, keyDir = 0;
  let items = [];
  const reset = () => { px = 210; score = 0; lives = 3; over = false; items = []; tick = 0; };
  const setX = (clientX) => { const r = cv.getBoundingClientRect(); px = Math.max(36, Math.min(384, (clientX - r.left) * (420 / (r.width || 420)))); };
  cv.addEventListener('pointermove', (e) => setX(e.clientX));
  cv.addEventListener('pointerdown', (e) => { setX(e.clientX); if (over) reset(); });
  cv.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'a') keyDir = -1; if (e.key === 'ArrowRight' || e.key === 'd') keyDir = 1; });
  cv.addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) keyDir = 0; });
  rst.addEventListener('click', reset);

  const step = () => {
    if (api._pageStill && !api._pageStill(el)) { cancelAnimationFrame(raf); return; }
    px = Math.max(36, Math.min(384, px + keyDir * 7));
    if (!over) {
      if (++tick % 24 === 0) items.push({ x: 24 + Math.random() * 372, y: -12, vy: 2.3 + Math.min(3, score / 80), bad: Math.random() < 0.28 });
      items = items.filter((it) => {
        it.y += it.vy;
        const hit = Math.abs(it.y - 284) < 16 && Math.abs(it.x - px) < 42;
        if (hit) {
          if (it.bad) { if (--lives <= 0) over = true; } else { score += 10; if (score > best) best = score; }
          return false;
        }
        return it.y < 340;
      });
    }
    g.fillStyle = '#070611'; g.fillRect(0, 0, 420, 320);
    for (const it of items) {
      g.fillStyle = it.bad ? '#ff4d6d' : '#ffd166';
      g.beginPath(); g.arc(it.x, it.y, it.bad ? 9 : 8, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#6cf0f0'; g.fillRect(px - 36, 282, 72, 12);
    if (over) {
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = '700 24px system-ui, sans-serif';
      g.fillText('Game Over · Score ' + score, 210, 154);
      g.font = '400 14px system-ui, sans-serif'; g.fillText('Click canvas or Restart to play again', 210, 182);
    }
    hud.textContent = 'Score ' + score + ' · Lives ' + lives + ' · Best ' + best;
    raf = requestAnimationFrame(step);
  };
  if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(step);
}

export default {
  name: 'instant-game',
  instantGameOf,
  examples: ['make a game', 'make me a game', 'build a game', 'create a playable game', 'make a quick game'],
  nearMisses: ['how to make a game', 'make a game plan', 'make a board game', 'play chess', 'play maze dash'],
  match(lower, text) { return instantGameOf(text || lower); },
  run(text, api) {
    if (!instantGameOf(text)) return 'none';
    api.showPage((el) => mountGame(el, api));
    return 'instant-game';
  },
};
