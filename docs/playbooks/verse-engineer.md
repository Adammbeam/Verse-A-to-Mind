# Verse's engineer

**Starts when:** every 2 hours, or someone runs the Verse engineer workflow by hand. A deploy does not start it. Verse deploy stays parked, and Cloudflare Pages owns deploys.

**Commands:** `.github/workflows/verse-engineer.yml` runs `node tools/pr-doctor.mjs` and `node tools/priority-pick.mjs`. `node tools/live-verify.mjs` is still in the live job and does not run while Verse deploy is parked. The coder it calls is `node tools/verse-coder.mjs` on Workers AI, then the free-tier keys the free-resource router already lists (OpenRouter, Groq, Gemini, Cerebras) when they are set. This run does not pass `VOID_OWNER_TOKEN`, so the paid `/api/coder` fallback cannot start.

**It worked when:** the stuck pull request has a new commit from main and is still open, and `/progress/nightly.json` names a share and a next pick. `/scoreboard/` shows the same share for the last 14 days. The page check stays off while Verse deploy is parked.

**Mistakes:** reading a whole large file (use region, then patch). Closing a pull request or skipping a check to make a list shorter. Counting every Actions bot pull as the loop (only `loop/`, `verse/`, `tower-self/` and the loop's own titles).
