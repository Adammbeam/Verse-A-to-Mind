# Codestore Change Request skill (2026-12-03)

- **Skill:** `codestore-cr` (`void-live-deploy/skills/codestore-cr.js`, order `12190-codestore-cr`, tests `tools/codestore-cr-skill.test.mjs`).
- **What it does:** Turns the GitHub PR/Actions landing gate into a runnable Verse codestore Change Request card (`cr/<seat>/<slug>` via `tools/codestore.mjs`, `void-live-deploy/lib/codestore.js`, and `tools/verse-runner.mjs`), reusing the existing R2/D1 estate documented in `BASE.md` and `docs/SALVAGE.md`.
