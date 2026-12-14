# Verse version numbers

Owner, Dec 14 2026: "the newer verse announcements should say version number".

## Scheme

**Verse 1.<n>**, where *n* is the number of change requests the runner has landed on main.

- Every landing by the runner is a merge commit titled `change request cr/<seat>/<name> (<sha>)`. *n* counts those commits.
- The first such landing (Dec 2 2026) is Verse 1.1. *n* only grows, so a later version is always a higher number.
- A landing pass that lands several change requests together raises *n* by that many.
- Verse had no site version before this. The only earlier number, `server.json` "version" (1.7.0), belongs to the MCP registry listing of Verse's tools, not to the site, so it is left alone.

## Where it is written

- `tools/verse-version.mjs` counts the landings from git. `node tools/verse-version.mjs` prints it.
- Every runner deploy calls `stampVersion` (`tools/verse-runner.mjs`), which writes `void-live-deploy/version.json`: the current version plus the landing time of each version, so older changelog lines can be matched to the version they shipped in.
- A deploy that does not run the runner (for example the old GitHub rebuild) serves the committed `version.json`, which can be behind until the next runner deploy.

## Where it shows

- `GET /api/version`: `{ version, label, landed, at, commit, scheme }`.
- `GET /api/whats-new?days=7`: adds `version`, `label` and `groups` (each `{ version, day, heading, lines }`, newest first). A weekly post can read `version` here or from `/api/version`.
- `/whats-new/`: each group is headed "Verse 1.x · Dec 14", newest at the top.
- The owner's build notes at `/updates/` and the phone notification: the note starts "Verse 1.x · ", and the notification title is "Verse 1.x shipped".
