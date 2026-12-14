# Starfall Stacks — reuse list (from Stack Tower + Merge Verse)

## Board
- Stack Tower: `void-live-deploy/games/stack-tower/index.html` — canvas `#cv` (360x360), CSS grid `#board`, `draw()` renders tower blocks.
- Merge Verse: `void-live-deploy/games/merge-void/app.js` — `W=320,H=180,N=4,T=36,GAP=4,OX,OY` grid layout; `draw()` renders tiles on canvas `#c`.
- Reuse: Merge Verse's grid math (OX, OY, T, GAP) and tile rendering; Stack Tower's canvas sizing.

## Input
- Stack Tower: `document.getElementById('drop').onclick` (drop block), `#start` button, keyboard none (tap only).
- Merge Verse: `addEventListener('keydown', ...)` (arrow keys/WASD), `c.addEventListener('pointerdown/pointerup')` for swipe, `#new` and `#undo` buttons.
- Reuse: Merge Verse's swipe + keyboard input handlers; Stack Tower's tap-to-drop.

## Scoring
- Stack Tower: `score`, `saveBest()`, `KEY='a2m.stack-tower.best.v1'`, localStorage best.
- Merge Verse: `S.score`, `S.best`, `S.combo`, `KEY='a2m.merge.best.v1'`, `hud()` updates score/best/top/combo.
- Reuse: Merge Verse's combo multiplier and hud() pattern; Stack Tower's best-score persistence.

## Sounds
- Stack Tower: `beep(f)` using AudioContext oscillator, gain 0.04, 0.08s. `soundOn` toggle, localStorage 'a2m.stack-tower.best.v1'? (sound key: none shown; uses `sound` button).
- Merge Verse: `beep(f, d=0.07)` square wave, gain 0.04, muted via localStorage 'a2m.void.arcade.sound.v1'. `#mute` button.
- Reuse: Merge Verse's muted beep with localStorage persistence and square wave type.

## Arcade entry
- Stack Tower: `void-live-deploy/games/stack-tower/index.html` (self-contained, inline script).
- Merge Verse: `void-live-deploy/games/merge-void/index.html` + `app.js` + `color.js`.
- Arcade listing: `void-live-deploy/arcade/index.html` related nav; games listed via `mountRelated` in arcade/app.js.
- Reuse: follow merge-void's multi-file pattern (index.html + app.js + color.js) and arcade nav link.

## Files to reuse
- `void-live-deploy/games/merge-void/color.js` — `tileFill(v)` for tile colors.
- `void-live-deploy/games/merge-void/app.js` — `slide()`, `spawn()`, `draw()`, `hud()`, `reset()` logic.
- `void-live-deploy/games/stack-tower/index.html` — canvas setup, best-score, drop mechanic.
- `void-live-deploy/lib/how-to-start.js` — `howToStart()` for onboarding.
