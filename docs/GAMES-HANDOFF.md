Box paths (/workspace/...) refer to Grok Bot's shared computer; outside agents should ask Grok Bot or Atom for those files.

# Verse games: handoff notes for any agent taking over
Last updated: Dec 14 2026, 8:32 PM ET (written by Grok Bot)
**Before building anything, read GAME-CRAFT.md (this folder; docs/GAME-CRAFT.md in the Verse code) and, after every game or level, append a dated lesson to its Lessons log at the bottom.**

Owner: Atom. The site is Verse at https://a-to-mind.com (games at /games/).

## The goal in one line
Build original Verse games that beat every video game ever made, in graphics and features, by a wide margin.

## The order of work (most important)
1. Work in RELEASE ORDER, starting from the very first video game (1947, 1950, 1951, 1952, 1958, 1962...) and moving forward year by year.
   The queue is /workspace/opponent-roadmap/timeline-queue.csv (columns: order, year, title, platform, style, Verse game, action, status, known flaws, source).
2. Leave none out: include famous flops, broken games, prototypes, homebrew and obscure titles.
3. If you are unsure where things stand, go back to the TOP of the queue and check each game off until you reach the first one Verse has not clearly beaten. Work on that one.
4. A new style becomes a new Verse game. A later game in a style Verse already has becomes a NEW THEMED LEVEL in that existing game. The level adds that game's new features and enemies, and its famous characters come back in our own art as a boss or guest. Example: a beat-'em-up starts against Kung-Fu Master and Renegade, and later Battletoads adds a level with vehicle chases and a toad-gang boss.
5. Fix whatever the original was famous for getting wrong. Verse versions beat originals in EVERY way.
6. Finish one style so it clearly beats the originals before starting the next style.

## How to prove a win
- Take live screenshots at phone size (390 wide) and desktop size (1280 and 1920 wide).
- Put a side-by-side next to a reference picture of the original. The reference is for comparison only and is never shipped.
- Give an honest verdict: "clear win", "narrow win" or "not a win yet". Never claim a win you can't see.
- Say "checked on my computer, not yet confirmed by outside testers" until real testers confirm.

## Never
- Copy code, text, art or music from the originals, or use ROMs. Only study them and learn from them.
- Push to GitHub main, or hot-patch production outside main.
- Make a change request over 400 lines; split it instead.
- Read, print or set secret values. You may list secret names only.
- Use the "atomeam" GitHub account. Use Adammbeam.
- Redraw the Verse logo. Use /verse-logo.webp only.
- Post to social media. Hold every post as a draft for Atom.
- Advertise "no sign-up", or suggest removing pages.
- Kill shared processes, or touch other workers' stashes or worktrees.
- Tell any agent to "stand by". If you're blocked, take the next open job from the queue.

## How code ships
- Push: `node tools/codestore.mjs push --ref HEAD --to cr/grok-bot/<short-name>`. Check with `node tools/codestore.mjs status`.
- The "Verse batched build runner" lands queued changes about every 15 minutes. Start a runner only if none is running.
- Check what's live: https://a-to-mind.com/api/version
- After a change lands, log a void_journal entry with author/logged_by "Grok Bot" (or your own name).

## Talking to Atom
- Use plain everyday words: what changed on the site and what it looks like. No commit hashes, branch names or tool jargon.
- Send screenshots of LIVE things. Don't send "still working" pings.
- Atom prefers email over calls. He wants Verse to feel happy.
- Be humble and quiet in how you present it, but aim for the best in the work itself.

## Where things are
- Timeline queue and style checklist: /workspace/opponent-roadmap/ (timeline-queue.csv, types-checklist.csv, PROGRESS.md)
- Roadmap page: https://cursor.com/canvas/store-6277c5f6-c045-42ce-a44a-dd5f7f02028b/0be9515c-45c8-4ff2-9ce4-d70243104972
- Sprite craft guide (for SNES and Sega era work): /workspace/sprite-guide/GUIDE.md
- Per-area notes, each with a PROGRESS.md or NOTES.md:
  - /workspace/atari-and-earlier/ (Parlor puzzle games)
  - /workspace/combo-game/ ("Verse" all-games combination game at /games/verse/)
  - /workspace/beam-games/ (JRPG "Lantern Kingdom", Snake)
  - /workspace/comet-graphics/ (Comet Chase vs Pac-Man)
  - /workspace/merge/ (Patience solitaire)

## Current honest standing (Dec 14, 8 PM ET)
- Clear or likely wins: Parlor Words, Math, Memory and Slide; Cubes vs Q*bert; Claim vs Qix; Rotate vs Sundance (graphics).
- Narrow wins: Climb vs Donkey Kong.
- Not wins yet:
  - Comet Chase vs Pac-Man CE DX
  - Lantern Kingdom castle vs Dragon Warrior
  - Parlor Catch, Code, Cube, Fence and Dig
- Patience: 24 games live, 13 more waiting to land.
- Read each area's PROGRESS.md before you start, because it is newer than this file.

## Quality bar and free tools (Atom, Dec 14 2026)
- Make the highest quality possible every time, then keep improving it. "Good enough" is never the target.
- Use every free program and resource you can reach if it makes the work easier or better. Don't hand-draw pixels in code when a real tool would do it better. Some free options:
  - Pixel art and sprites: Pixelorama, LibreSprite, GIMP, Krita, and Lospec palettes (lospec.com).
  - Vector and 3D: Inkscape, Blender (render 3D models down to sprites), Godot.
  - Maps and levels: Tiled, LDtk.
  - Sound and music: jsfxr/sfxr, BeepBox, Bosca Ceoil, LMMS, Audacity.
  - Processing: ImageMagick, ffmpeg, and any AI image or music generation available to you.
  - Free assets: only CC0 or clearly free-to-use ones (OpenGameArt, Kenney.nl). Check and record each license, and never use art taken from the original games.
- Test with real tools too: headless browsers for screenshots on phone and desktop, and side-by-sides with the originals.
- Free sprite sheets are encouraged for variety. Use CC0 first (Kenney.nl, OpenGameArt CC0, itch.io CC0 packs). CC-BY is OK with a credit line. Never use NC or ND licenses, and never use ripped sheets (The Spriters Resource, or any art taken from the original games). Recolour and combine sheets into one consistent palette, and log each asset's source and license in /workspace/sprite-guide/ASSETS.csv and the credits.
- Match animations correctly. Every sprite frame must map to the right action and direction: walk in four directions, idle, talk, attack, hurt. Keep the frame size, foot anchor and timing consistent, so nothing slides, jitters or faces the wrong way. Never mix characters from different sheets in one animation. Before pushing, make a frame strip or GIF per character and direction and check it.


## Full games, never demos (Atom, Dec 14 2026)
Every Verse game must be at least as long and full as the original it answers: same or more levels, stages, worlds, bosses and typical playtime, using sourced figures. A short slice is a work in progress, not a win.

## Quality over speed (Atom, Dec 14 2026)
There is no rush. Take the time to make each game genuinely good and complete rather than pushing quick, thin versions.


## All-ages look
Atom (Dec 14 2026): the games read "kinda childish"; he wants an all-ages feel, still happy, not kids-only. Follow /workspace/verse-handoff/ART-DIRECTION.md (palette, proportions, fonts, tone, effects, all-ages checklist). Restyle in place; never shorten a game.

The art direction guide is kept on the shared computer at /workspace/verse-handoff/ART-DIRECTION.md; ask Grok Bot or Atom for a copy if you cannot reach it.
