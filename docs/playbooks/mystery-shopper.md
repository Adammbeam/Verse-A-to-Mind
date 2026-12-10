# Mystery shopper

**Starts when:** the automations clock runs (`POST /api/automations/tick`, every five minutes). The shopper routine is due every six hours, four times a day.

**What it does:** `applyShopper` in `lib/mystery-shopper.js` fetches the public site as a stranger. It sends no cookie and no key. It uses GET only. Home, the store, the receipt lookup, the arcade, Verse Pong, and four other games (rotating through the day) are opened at a phone width and a desktop width. A checkout button is noted and never submitted. Health, the store list, the site map, and the scripts on the home page, Pong, and the arcade are checked. Broken things, then friction, then missing things a visitor would expect, are filed on `void_queue` with targets `shopper:*`. The report is stored in `void_team_crew` as `shopper:latest`.

**How to tell it worked:** `node --test tools/mystery-shopper.test.mjs` passes. After a deploy, the next clock tick writes the row. A stranger opening `/shopper/` or `/api/shopper` gets a not-found page. The owner, signed in, sees the score, the trend, and what to build next at `/shopper/`.

**A new break:** the first time a broken finding appears, one line is said in #general. Later walks stay quiet about the same break.

**Build-updates seam:** when `lib/build-updates.js` exports `notifyOwner`, pass `notify: (env, note) => notifyOwner(env, note)` into `routinesTick`. The walk already calls `deps.notify` and does nothing when it is absent. No new secret and no new binding.

**What it will not do:** pay, sign in, run a browser, or follow a link off the site. A script file that does not load is a break. A not-found that appears only after the script runs is outside this walk.
