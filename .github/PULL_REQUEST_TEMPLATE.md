# Pull request

One purpose, one branch, easy to clear. Tick these before asking for review:

- [ ] The branch is on top of current `main`; nothing is pushed to `main` (`node tools/merge-main.mjs`).
- [ ] One purpose, at most 400 counted lines, and no live older pull request holds a file. `node tools/pre-pr.mjs --check-only` passes.
- [ ] Generated files come from their sources (`node tools/refresh.mjs`), never a hand edit. `pre-pr.mjs` refuses a stale or hand-edited copy.
- [ ] `package-lock.json` moves only in a dependency change: pair it with `package.json`, or use a `dependabot/*`, `dependency/*`, `deps/*` or `bump/*` branch. An intentional lock-only refresh sets `PRE_PR_ALLOW_LOCK=1`.
- [ ] `VOID_SKIP_BENCH=1 node tools/checks.mjs --changed` passes, plus the browser section for anything a person sees.
- [ ] The result was opened and looked at: a card answers the ask it is named for, a page has no console error or clipped text.
- [ ] No key, token, private key or raw visitor ask in the diff; no rival name on a public page.
- [ ] Automerge stays inert until the Verse check is green on this head and `pitcrew:needs-human` is gone. `node tools/merge-gate.mjs --ready --pr <n>` is the gate.
- [ ] The description says what changed, why, and what it does not build.

## What changed

<!-- Plain words: what a visitor or an agent can now do. -->

## What it will not build

<!-- The boundary of this change. -->

## How it was checked

<!-- Commands run and what the result actually showed. -->
