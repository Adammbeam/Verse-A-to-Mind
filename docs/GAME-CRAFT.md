Box paths (/workspace/...) refer to Grok Bot's shared computer; outside agents should ask Grok Bot or Atom for those files.

# Verse Game Craft Guide
Last updated: Dec 14 2026 (Grok Bot). Read this BEFORE building any Verse game or level. Append a lesson to the log at the bottom AFTER every game.

Numbers marked (src) came from a source linked in the Sources section. Numbers marked (Verse default) are our starting values; tune them by playing. Everything here is summarized in our own words. Never copy code, text, art or music from other games.

## 0. The 10 rules that matter most
1. Feel first: it must feel good to move before anything else is added. A ball that moves well beats a pretty sprite that sticks.
2. Forgive the player a little (coyote time, jump buffer, wide hitboxes for the player, small hitboxes for hazards).
3. Every hit, pickup, jump and death gets feedback: motion + particles + sound, at least.
4. Teach by playing. Safe first try, then a test, then a twist. No text walls.
5. Every enemy and boss attack has a visible tell and a fair counter.
6. Real art: palette, silhouette and animation are checked, never a plain ball or box standing in for a character.
7. One palette per game. Free art is recoloured to it and logged in ASSETS.csv.
8. 60 fps on a mid phone. No new objects inside the game loop.
9. Try it with a touch screen at 390 px wide and with a keyboard at 1280 px.
10. Beat the original on purpose: list its famous flaws first, then fix each one and prove it with a side-by-side.

## 1. Game feel and juice
Game feel is real-time control of something in a simulated space, plus polish (Swink). If a game plays flat, the problem is nearly always in the input response or the feedback, not in the levels.
### 1.1 Control forgiveness (platformers and action)
- [ ] Coyote time: still allow a jump a few frames after walking off an edge. Start at 0.08-0.15 s, i.e. 5-9 frames at 60 fps (src). Celeste uses about 6 frames (src). Over about 0.2 s it starts to feel like a mid-air jump (src).
- [ ] Reset the coyote timer to 0 when the jump fires, or the player gets a free second jump.
- [ ] Jump buffer: remember a jump press made a few frames BEFORE landing. Start at 0.08 s (5 frames), range 0.05-0.12 s (src). Celeste is about 4 frames (src).
- [ ] Apply the same buffer idea to attack, dash, interact, and menu taps. Any action that is pressed slightly early should still happen.
- [ ] Variable jump height: keep rising while the button is held up to about 0.2 s, cut the rise when released (src). Add a little extra gravity when falling so the jump feels snappy.
- [ ] Design jumps from numbers: gravity = 2 x height / timeToPeak squared, jump speed = 2 x height / timeToPeak (src). Say "72 px high, peak at 0.35 s" and compute the rest.
- [ ] Corner correction: if the head clips a ledge corner by 1-3 px, slide the player over instead of stopping the jump (Verse default).
- [ ] Make player hitboxes a bit smaller than the sprite and give pickups a bit larger reach (Verse default).
- [ ] Acceleration: a short ramp up (3-6 frames) and a quicker stop than start. Instant turn-around feels twitchy, a long slide feels like ice (Verse default).
### 1.2 Movement and collision that does not glitch
- [ ] Use boxes that line up with the grid (axis-aligned), move one pixel at a time, stop at the first wall, and keep the leftover fraction for the next frame. This is what Celeste and TowerFall do (src). It stops tunnelling through walls.
- [ ] Moving platforms: carry whatever stands on top, push whatever overlaps, squish if trapped between two solids (src).
- [ ] Never let the player and solid ground overlap after a move. If they do, that is a bug to fix, not to hide.
### 1.3 Juice: layers you add one at a time
Vlambeer's "Art of Screenshake" talk adds one layer at a time: muzzle flash, animation, screen shake, a short pause on hit, camera kick, sound, then removing the cost or friction (src). Do the same, play after each layer, and keep only what helps.
- [ ] Hit stop (a tiny freeze on impact): light hit 35 ms, medium 55, heavy 70, critical 90; past about 120 ms it feels like lag (src). Vlambeer showed a pause of only about 20 ms already helps (src).
- [ ] Hit flash: white or colour overlay on the target for 2-3 frames (src). Attacker shakes about +-3 px while frozen (src).
- [ ] Screen shake with "trauma": a number from 0 to 1. Small hit adds about 0.25, explosion about 0.6, never above 1; shake size = trauma x trauma, and trauma drains steadily each second (src). Use smooth noise, not pure random, and make the shake small and short for rare big moments only.
- [ ] Always give the player a "reduce shake and flashes" option and respect it (also for photosensitive players).
- [ ] Squash and stretch: stretch along the move when jumping or falling, squash on landing for 2-4 frames. Keep the area about the same.
- [ ] Particles: dust on landing and turning, sparks on hits, a burst on pickups, a trail on fast things. Short life (0.2-0.6 s), fade and shrink them (Verse default).
- [ ] Sound on EVERYTHING: different sound for each surface or hit; raise pitch a step per combo hit so chains sound musical (src).
- [ ] Easing: never move UI or pickups at a flat speed. Use ease-out for things arriving, ease-in for leaving, ease-out-back for pop-ins. Linear only for constant things like scrolling.
- [ ] Anticipation then action then follow-through, even for UI: a button squashes slightly on press and pops on release.
- [ ] Scoring and rewards: numbers float up from the thing that earned them, the counter ticks up instead of snapping.
- [ ] Juice rule: juice must never hide the playfield. If you can't see the player or a hazard during an effect, cut the effect.

## 2. Controls: phone and desktop
- [ ] Support keyboard (arrows and WASD, Space/Z/X for actions), gamepad if cheap, and touch. Show only the controls for the device in use.
- [ ] Touch targets: at least 44 pt (Apple) or 48 dp (Google); about 50 px is comfortable, 42 px is the floor (src). Leave space between them.
- [ ] About half of people play one-handed with a thumb (Hoober's study, src). Put the main controls in the bottom corners where thumbs rest, never at the top.
- [ ] Left thumb moves (stick or pad), right thumb acts (1-3 big buttons). Make the stick appear where the thumb lands (floating) so no one misses it.
- [ ] Never put a button where a swipe or system gesture lives (bottom edge, side edges). Add 16-24 px safe margin.
- [ ] Prevent page scroll, pinch-zoom and double-tap zoom on the canvas (touch-action: none) and handle pointer events, not only touch.
- [ ] Support multiple touches at once (move while jumping).
- [ ] Let the player pause easily, resize safely and rotate the phone without losing the game.
- [ ] Any "hold" control needs a tap alternative; any time-critical tap should be forgiving (buffer, section 1.1).
- [ ] Test the touch controls on a real small screen or at 390 px wide with finger-sized dots, not just with a mouse.

## 3. Level design and teaching without text
The best-known example is Super Mario Bros 1-1. The first enemy can only be passed by jumping, so a player learns the jump once. A mushroom then slides out under a low ceiling, bounces off a pipe and reaches the player so it can't be missed, and it is harmless, so the player learns "good things come at me too". The designers kept simulating what a new player would do (src).
- [ ] Pattern for every new idea: SAFE (the idea alone, no way to die), TEST (the idea with a small risk), TWIST (the idea combined with an old one), then move on.
- [ ] Show the danger before the player can be hurt by it (a spike seen from a safe ledge, an enemy that walks past behind glass).
- [ ] Use shape, colour and motion as the language: the same look always means the same thing across the whole game (red = hurts, gold = collect).
- [ ] Light and framing lead the eye: put the goal, an exit, or a reward at the edge of the view early.
- [ ] Make the first screen so simple only one thing is possible (src, onboarding writing). No tutorial popup. If a hint is truly needed, show a one-icon prompt next to the object for the first time only.
- [ ] Short screens/rooms (Celeste style): small challenges, instant retry, a very short respawn so failing costs seconds, not minutes (src).
- [ ] Alternate tension and rest: after every hard section give a calm spot, a pickup or a view (src).
- [ ] Give the player a choice: a safe slow route and a risky quick route, or an optional reward off the main path.
- [ ] Use landmarks so the player can say where they are (a tower, a coloured door). Loop back through places in a changed way (a gate opened, a bridge fallen).
- [ ] Watch for "blind jumps" and "unseen hits": if a new player can't see what kills them, redesign the screen.
- [ ] Build the level in a quick grey-box first. Play it five times before drawing any art.

## 4. Difficulty curves
- [ ] Difficulty is a wave, not a straight line: rise, dip so the player feels strong, rise higher (src).
- [ ] One new thing at a time. New enemy appears alone first, then with older enemies.
- [ ] Death must be fast to recover from: checkpoint close to the challenge, restart in under 2 seconds, keep what the player earned when it is fair.
- [ ] Aim for a first-time clear on the first 3 rooms by almost everyone, and a real fight by the middle (check with fresh players, section 12).
- [ ] Celeste approach: it is hard but fair because retries are instant and an assist option exists; an optional "easier" mode does not take away the pride of the hard mode (src).
- [ ] Offer easy / normal / hard or assists (slower speed, extra lives, skip) for games with arcade difficulty. Famous brutal originals lose players; ours should welcome them and still reward masters.
- [ ] Rubber banding: if a player dies 3 times in a row to the same spot, quietly help (extra health pickup, a hint, slightly slower enemy). Never tell them.
- [ ] Scoring and unlocks must reward mastery: perfect runs, speed, no-hit bonuses.

## 5. Enemies and bosses
### 5.1 Enemies
- [ ] Each enemy has ONE clear job (chase, block, shoot, ambush) and a shape and colour that tells the job at a glance.
- [ ] The Pac-Man ghosts are the model: each has a different target rule (Blinky chases directly, Pinky aims ahead of Pac-Man, Inky uses Blinky as a pivot, Clyde runs home when close) and the whole group switches scatter / chase / frightened on a timer (src: Pac-Man Dossier). Different jobs make groups interesting.
- [ ] Telegraph before attacking: a wind-up pose, a flash, a sound. Fast enemies need a longer wind-up, not a shorter one.
- [ ] After every attack, give a recovery window where the enemy can be hit. That is the heart of fair combat.
- [ ] Enemies enter from sight lines the player can see, never spawn on top of the player.
- [ ] Limit how many enemies attack at once (2-3 near the player, rest waiting) so crowds are fair.
### 5.2 Bosses
- [ ] A boss is a test of what the level taught. Use the same moves and rules, at a bigger scale.
- [ ] Readability makes a fair fight: patterns repeat so the player can learn them, each attack has a tell and a counter (src: Death's Gambit talk).
- [ ] 3 phases is plenty: phase 1 shows the basic pattern, phase 2 adds a twist, phase 3 mixes them with less rest. Change the pattern, not just the health bar.
- [ ] Make the arena part of the fight (platforms, pillars to hide behind, moving hazards).
- [ ] Boss gets a big entrance, a health bar, a unique silhouette and a victory moment (hit stop 90 ms, flash, music change).
- [ ] In a "level per rival" game the rival's famous characters return in OUR art as the boss or a guest. Keep a nod, never a copy of their look.

## 6. Pixel art and sprites
### 6.1 Palette and light
- [ ] One palette per game. 4-8 colours gives a tight classic look, 16-32 is a flexible working palette (src). Pick one from Lospec or build your own ramps.
- [ ] Build ramps of 3-5 shades per material and shift the hue as you go darker: shadows lean cool, highlights lean warm; saturation peaks in the middle of the ramp (src).
- [ ] One hue per material (leaves green, wood warm brown, stone grey-blue) so objects read as different things (src).
- [ ] Light comes from one direction in the whole game (top-left is the common choice).
- [ ] Outlines: a darker version of the fill colour (a "selective outline") looks softer than pure black; use a strong outline only on things the player must spot (enemies, items).
- [ ] Background is lower contrast and less saturated than anything the player can touch. Hazards use the brightest, warmest colours.
### 6.2 Readability and silhouette
- [ ] Fill the sprite with its black silhouette. If you can't tell hero from enemy from pickup by shape alone, change the shape.
- [ ] Test at actual size on a phone. If detail disappears, remove it.
- [ ] Hero has the most contrast in every scene. Give the hero a signature colour no enemy uses.
- [ ] Heads and hands are a bit big, feet and shoulders clear, so the facing direction is obvious at 16-32 px.
- [ ] Never anti-alias or blur: scale with whole numbers (2x, 3x, 4x) and set imageSmoothingEnabled = false plus CSS image-rendering: pixelated (src: MDN).
### 6.3 Top-down / 3/4 view, tiles, trees and furniture
- [ ] Pick a tile size (16x16 or 32x32) and keep EVERY object on that grid. Objects can span several tiles, never half tiles (src: SLYNYRD Pixelblog 21).
- [ ] 3/4 view shows the top surface AND the front face. Walls show a front face (darker) and a top edge (lighter). Characters stand with feet at the bottom of the tile.
- [ ] Depth sorting: draw things in order of their bottom edge (feet y). Trees, tables and the hero then pass in front of and behind each other correctly. Use a separate "tall things" layer for treetops and roofs the hero can walk behind.
- [ ] Trees: a trunk on the ground plus a leaf crown made of 3-4 clumps with light on top-left and dark underneath. Background trees can be simple blobs (dark mass with a lighter highlight), detail only on foreground trees (src). Make 3+ kinds (oak, pine, autumn) and vary size and flip them for variety.
- [ ] Furniture: draw top and front faces, a drop shadow 1-2 px on the floor, and one clear highlight edge. Table, chest, barrel, shelf, bed, lamp each need a unique silhouette. Props that open (chests, doors) need an open frame.
- [ ] Ground: 2-3 variants of grass and dirt with a few random flowers or pebbles; blend edges with transition tiles; never repeat an obvious pattern.
- [ ] Make a tile sheet first, test a small map, then draw the rest.
### 6.4 Free sprite sheets and tools
- [ ] Use free art for variety only if the licence allows it: CC0 first; CC-BY only with credit; never NC or ND; never ripped art from the original games. Log each asset in /workspace/sprite-guide/ASSETS.csv.
- [ ] Recolour everything to the game's palette so mixed sheets look like one game. Keep one pack per character: do not mix frames from different sheets.
- [ ] Free editors: Pixelorama (full-featured, runs on web and desktop), LibreSprite, Piskel (browser). Tiled for maps. Lospec for palettes and tutorials (src).
- [ ] Export a flat strip or sheet per animation with fixed frame size so code is simple: same width and height per frame, feet at the same anchor.

## 7. Animation
### 7.1 Walk cycles
- [ ] A walk is two steps, each with four key poses: contact (front heel lands, legs wide), down (weight lands, body at lowest), passing (supporting leg straight, other leg swings past), up (back foot pushes off, body at highest) (src: SpritePilot, after Williams' Animator's Survival Kit).
- [ ] 8 frames keeps every pose and is the sensible minimum for bigger characters. 6 frames comes surprisingly close. 4 frames is stiff (legs alternate but the body glides); bob the body by 1 px on the passing frames to rescue it (src).
- [ ] Same walking pace in any frame count: 4 frames at 180 ms, 6 at 120 ms, 8 at 90 ms (a cycle of about 720 ms) (src). Playing 4 frames faster just makes the character run faster, it does not smooth it.
- [ ] Arms swing opposite to legs. Keep the step length equal to how far the ground scrolls per frame or the feet slide ("moonwalking").
- [ ] Make 4 directions (down, up, left, right) for top-down; right = left flipped only if the character is symmetrical (no sword hand or logo on one side).
- [ ] Idle: 2-4 frames of slow breathing (1 px chest or head bob), 400-600 ms per frame (Verse default).
### 7.2 Action animation
- [ ] Anticipation: a small move in the opposite direction before the main action (crouch before jump, pull back before a swing). 2-4 frames (src: pixelart.school).
- [ ] Contact frame held longer: holding the impact frame about 150 ms instead of about 80 ms makes a hit feel strong; short frames for the fast parts, long holds for the poses (src).
- [ ] Smear frames: for very fast swings, draw one frame stretched along the motion. Use 1-2 frames, not more.
- [ ] Follow-through: hair, cloth, tails and weapons keep moving 2-3 frames after the body stops.
- [ ] Hurt: 1-2 frames, white flash, knockback. Death: a clear 4-8 frame sequence, never just disappearing.
- [ ] Think in milliseconds, not frames per second: write the time each frame is shown, not a global fps (src).
- [ ] Check every animation as a strip and a looping GIF BEFORE pushing. Confirm: right action, right direction, same frame size, same foot anchor, no flicker between frames, loop is clean.

## 8. Sound and music
- [ ] Sound effects: make them in jsfxr (sfxr.me, free in the browser). Presets: Pickup/coin, Laser/shoot, Explosion, Powerup, Hit/hurt, Jump, Blip/select. Use "Mutate" to make variants so repeats don't sound the same, then export WAV (src).
- [ ] Each of these needs a sound: jump, land, hit, hurt, die, pickup, menu move, menu select, win, lose, enemy tell, boss entrance.
- [ ] Keep sounds short (under 0.5 s except big events) and use 3 volume tiers so important sounds stand out.
- [ ] Play two or three variants randomly for common sounds (footsteps, hits) and nudge pitch a little.
- [ ] Music: compose in BeepBox (free browser chiptune tool, the song lives in the URL) (src). Use four lanes: lead, harmony, bass, noise drums.
- [ ] Loop length: 8-16 bars, roughly 20-40 seconds, ends where it begins (src). Make a calmer track for menus and a driving one for action; fade between them.
- [ ] Audio starts only after a tap or click in browsers: call AudioContext.resume() on the first user gesture and show a "tap to start" if needed (src: Chrome).
- [ ] Provide a mute button and separate music and effects volume. Default music a bit quieter than effects.
- [ ] Sound is part of feedback and of the tell: attacks, pickups and danger each get a distinct sound.

## 9. UI and onboarding
- [ ] Title screen shows the game within 2 seconds and lets the player start with one tap or key press.
- [ ] Start playing in under 10 seconds. Teach in the level (section 3), not in a manual.
- [ ] A small HUD: health, score and the one resource that matters. Large enough to read on a phone (text at least 14 px real size at 390 px width).
- [ ] Use icons and colour with text second; make text short and plain; max 2 lines in-game.
- [ ] Always show a way back to Verse (the site) and use the real Verse logo (/verse-logo.webp) only.
- [ ] Pause, restart and mute are one tap away on every screen.
- [ ] Game over is fast: show the score, one big "again" button, and put the player back in play within 2 seconds.
- [ ] Never write "no sign-up" in marketing text. Use plain words about what the game does.
- [ ] Accessibility: do not rely on colour alone, give contrast of at least 4.5:1 for text, make reduce-motion and shake options, allow remapping keys if the game has many controls.

## 10. Performance on phones
- [ ] Target 60 fps. Read the time each frame, update with a fixed step (for example 1/60 s) and render as often as the screen allows; this keeps speed the same on every device (src: Game Programming Patterns). Cap the catch-up (for example at 5 steps) so a slow frame can't spiral.
- [ ] Pre-draw anything repeated (backgrounds, tiles, text) to an offscreen canvas or ImageBitmap and use drawImage once per frame (src: MDN).
- [ ] Render at a low internal size (for example 320x180 or 384x216) and scale up by whole numbers. Smaller canvas = faster on phones and the crisp retro look for free.
- [ ] Only redraw what changed if the game is mostly still (puzzles, menus). Pause drawing when the tab is hidden.
- [ ] No new objects in the game loop. Make particle and bullet pools at load time and mark them active or inactive (src: object pool articles). This stops random stutters from garbage collection.
- [ ] Avoid heavy shadow blur, filters and large alpha-blended layers on canvas; pre-bake glows into a sprite.
- [ ] Round draw positions to whole pixels to avoid shimmer.
- [ ] Load images and sounds before the game starts and show a progress bar; keep total first load small (aim under 2 MB for a simple game, Verse default).
- [ ] Handle devicePixelRatio: scale the real canvas for sharpness but keep game logic in game pixels.
- [ ] For 3D (Three.js and similar): cap the pixel ratio at 2, reuse geometries and materials, limit lights (1-2), no per-frame allocations, and test on a phone.
- [ ] Add a quick frame-time readout in a debug mode (key or ?debug) and test the worst moment of the game, not the title screen.

## 11. Saves and replay value
- [ ] Save progress, settings and best scores in localStorage under a game-specific key; wrap reads in try/catch (private browsing can fail).
- [ ] Save at natural points (level end, checkpoint) and on pause, never mid-action.
- [ ] Provide reasons to replay: personal bests, a daily seed, unlockable skins, secret rooms, a harder mode, a time-attack, medals (bronze / silver / gold).
- [ ] Randomness with shape: variation in enemy placement or layout, but guaranteed fair (always a way through).
- [ ] A replay or ghost of the best run, where it fits, gives instant competition without servers.
- [ ] Show progress clearly (a level list, stars, percent) so players see what is left.
- [ ] Let the player share a score or a screenshot but never post anything for Atom; social posts stay drafts for his approval.

## 12. Playtesting and self-review
- [ ] Play it yourself first for 10 minutes. Write down every moment you wanted to skip, every time you died unfairly and every time the controls disappointed you.
- [ ] Run a silent test with 3-5 fresh players per round: three to five reveal most problems, and many rounds beat one big one (src: playtest guides). Watch, do not explain, do not help.
- [ ] After the session ask only: what were you trying to do, what confused you, when did you want to stop (src).
- [ ] Sort feedback into fix now (confusion, blockers), consider (taste), and ignore (their proposed solutions; keep the problem they point to) (src).
- [ ] When no humans are available, run an agent playtest: play the first 3 minutes at phone size with touch controls only, record screenshots at 0 s, 10 s, 30 s, 60 s, and write what a stranger would be confused by. Say this was an agent test.
- [ ] Test the odd paths: spam every button, die at the very first hazard, pause at the worst time, rotate the phone, switch tabs, mute and unmute, play 10 minutes without a reload (memory).
- [ ] Take screenshots at 390, 1280 and 1920 px wide and look for cut-off UI, tiny text and blurry pixels.
- [ ] Report honestly: "checked on my computer, not yet confirmed by outside testers".

## 13. How to beat a retro original (the Verse method)
1. Study the original: its mechanics, its numbers (speeds, timers, lives), its look, its sound, and what it was loved for. Use real sources (history articles, wiki, design write-ups). No ROMs, no copying code, art, text or music.
2. List what it was FAMOUS for getting wrong or being limited by. Put those in the "known flaws" column of timeline-queue.csv.
3. Keep what made it great (its core loop), then fix each flaw and add depth (more enemies, modes, levels, secrets, better feel, better graphics and sound).
4. Verse's version must win in graphics too. A plain ball or box is not a win. Use the palette, silhouette and animation rules above.
5. Prove it: live screenshots at phone and desktop sizes and a side-by-side with a reference image (comparison only, never shipped). Verdict: clear win, narrow win, or not a win yet.
6. A later game in a style we already have becomes a NEW THEMED LEVEL in our existing game, with the new rival's features and enemies, and its famous characters returning in our own art as boss or guest.
### 13.1 Examples of originals' famous flaws, and the fix
| Original | Famous flaw | Verse fix |
|---|---|---|
| Atari 2600 Pac-Man | Ghosts flicker because one sprite is shared by four ghosts, one shared colour, ghosts don't face their direction, wafers instead of dots, simplified maze (src: AtariOnline) | Draw four solid ghosts in four colours with eyes that look the way they move, real dots, the proper maze shape, and no flicker |
| Pac-Man (arcade) | Pinky aims wrongly when Pac-Man faces up because of a targeting overflow, and the 256th level is broken (src: Dossier and others) | Keep the four personalities but make targeting correct, and make endless levels play fine |
| Many early games | One life, no pause, no save, no difficulty options | Pause, continues, checkpoints, difficulty options, saved best scores |
| E.T. and similar rushed games | Confusing goal and falling into pits again and again (widely reported; verify with a source before citing) | Teach the goal in the first room, make pits visible and escapable |
| Famous "bad controls" games | Input lag, stiff movement | Coyote time, input buffer, tuned acceleration (section 1.1) |
Check each original with fresh sources before you write its flaws; add a link to the "source" column of the queue.

## 14. Before you push (checklist)
- [ ] The game starts in under 10 seconds and teaches itself with no text wall.
- [ ] Feel: coyote time, input buffer, hit stop, particles, screen shake (with reduce option) and sound are all in. Played for 5 minutes and nothing feels sticky.
- [ ] Touch controls work on a 390 px screen with real-sized buttons; keyboard works at 1280 px; no page scroll or zoom on the canvas.
- [ ] Art is on one palette, every sprite reads at phone size, animations checked as strips or GIFs (right frames, directions, anchors).
- [ ] Free assets have licences logged in ASSETS.csv (CC0 or CC-BY with credit); nothing ripped, no NC/ND.
- [ ] Sound: effects for every action, music loops cleanly, audio starts after a tap, mute works.
- [ ] 60 fps on a mid phone (or a note of what was measured); no objects created in the loop.
- [ ] Pause, restart, mute, and back-to-Verse work. Verse logo is the real file.
- [ ] Progress and best score save; broken saves can't crash the game.
- [ ] Side-by-side shots with the original's reference are taken, and the verdict is honest.
- [ ] Queue row, journal entry (author "Grok Bot"), and this guide's lessons log are updated.
- [ ] The change is under 400 lines (split if not), pushed to your own branch, never to GitHub main.

## Sources
- Celeste & TowerFall Physics (Maddy Thorson): https://www.maddymakesgames.com/articles/celeste_and_towerfall_physics/index.html
- Game Programming Patterns, Game Loop: https://gameprogrammingpatterns.com/game-loop.html
- MDN, Optimizing canvas: https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas
- Coyote time and jump buffer: https://sharik.fr/game-feel/blog/en/coyote-time-godot/ and https://gdcs.coody.app/game-feel/timing/coyote-time
- Hit stop timings: https://sharik.fr/game-feel/blog/en/hit-stop-game-feel/
- Vlambeer, The Art of Screenshake (Jan Willem Nijman): https://www.youtube.com/watch?v=AJdEqssNZ-U
- Juice it or lose it (Jonasson & Purho): https://www.youtube.com/watch?v=Fy0aCDmgnxg and a write-up https://devblog.heisarzola.com/gdcr-juice-it-or-lose-it/
- Juicing your cameras with math, trauma shake (Eiserloh, GDC 2016): https://archive.org/download/GDC2016Eiserloh/GDC2016-Eiserloh.pdf
- Steve Swink, Game Feel (2008): https://en.wikipedia.org/wiki/Game_feel
- Miyamoto on Mario 1-1: https://www.ign.com/articles/miyamoto-explains-how-super-mario-bros-world-1-1-was-created
- How Celeste teaches through level design (GMTK): https://www.youtube.com/watch?v=b2V7F-oB0do
- Boss readability (Death's Gambit, GDC): https://medium.com/@alex.kubodera/designing-difficulty-the-right-way-c3d04f642c9a
- The Pac-Man Dossier: https://www.gamedeveloper.com/design/the-pac-man-dossier
- Atari 2600 Pac-Man: https://atarionline.org/atari-2600-pac-man
- Walk cycle frame counts: https://spritepilot.com/blog/walk-cycle-frames
- Animation timing: https://spritesheetgenerator.online/blog/animation-timing-fps-pixel-art and https://pixelart.school/learn/pixel-art-anticipation
- Hue shifting: https://the-pixel.art/articles/hue-shifting-pixel-art-shading/
- Top-down pixel art: SLYNYRD Pixelblog 21 (objects) and 44 (trees): https://www.slynyrd.com
- Lospec tutorials and palettes: https://lospec.com/pixel-art-tutorials
- jsfxr: https://sfxr.me ; BeepBox: https://www.beepbox.co
- Web Audio autoplay: https://developer.chrome.com/blog/web-audio-autoplay
- Playtesting: https://www.jabali.ai/blog/how-to-playtest-your-game/ and https://unity.com/blog/how-to-playtest-your-first-video-game
- Touch target sizes: https://www.designmonks.co/blog/perfect-mobile-button-size and https://midrocket.com/en/guides/mobile-interface-design/
Raw notes: /workspace/verse-handoff/craft-notes.md. Excluded on purpose: Lemon64, KLOV, Lemon Amiga.

## Lessons log
Append one dated entry after every game or level: what worked, what failed, a number worth keeping, and one rule to add above. Format:
- YYYY-MM-DD, game/level (agent): lesson. Evidence (shot, test or number).
- 2026-12-14, guide created (Grok Bot): Comet Chase originally had no real art (a ball); every character now needs a silhouette, palette and animation strip check before pushing.
