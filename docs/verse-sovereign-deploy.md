# Stage 1: Sovereign Write & Deploy Loop (as built, 2026-12-02)

The first version of this page (#319) named files and endpoints that were never built. This is what exists, checked against the code.
The full path is `docs/github-free.md`.

## What was written before, and what is true

| #319 said | What is true |
|---|---|
| `node tools/migrate-codestore.mjs --pull --push R2` exports GitHub main to the store | No such file. `node tools/verse-runner.mjs --sync` (or `node tools/codestore.mjs push`) stores GitHub's main in the store. |
| `POST /api/code/deploy` deploys a sha | No such endpoint: a Worker cannot run wrangler, git or the tests. `node tools/box-deploy.mjs` deploys from a machine with git and wrangler. |
| Cloudflare Direct Upload API, or a wrangler `--arg-file` from KV | `wrangler pages deploy` with the machine's own wrangler login (no API token). |
| `git clone https://a-to-mind.com/git/verse.git` | The store is `https://a-to-mind.com/code/verse.git`, git's dumb HTTP protocol, and every read needs a team, runner or owner key (`node tools/codestore.mjs clone <dir>`). |
| `tools/clone.mjs` reads from the store | No such file. `node tools/codestore.mjs clone <dir>`. |
| `do: "patch"` writes blobs into the store and runs pre-pr on the server | `do: "patch"` files a proposal (`functions/api/proposals.js`). `node tools/local-ship.mjs --to-store` turns proposals into change requests `cr/proposal-<id>`. The server never runs node. |

## The loop

1. A seat pushes a change request: `node tools/codestore.mjs push --ref HEAD --to cr/<seat>/<slug>` (team key).
2. The runner (`node tools/verse-runner.mjs --watch`, a pass every 5 seconds) takes the merge lock on main (`POST /code/verse.git/lock`; a second claimant gets 409), merges the change request onto the store's main in a fresh clone, and runs the gates: secret scan, `tools/review-pr.mjs --gate`, `tools/merge-gate.mjs`, the wipe guard.
3. Green: `tools/box-deploy.mjs` uploads the merge to Pages production and proves it: the deployment is on top of wrangler's production list, `a-to-mind.com/api/health` serves its build and names its commit (`/commit.json`), and the everyday checks pass.
4. Proven: the store's main moves to the merge (compare and swap), the change request is `deployed`, the deploy is recorded. Not proven: the store's main (the tree that was live) is deployed again, the check is red, main never moved.
5. GitHub is a copy. The runner folds GitHub's main into the store while people still merge there (one `git ls-remote` when nothing moved), and records the `(#n)` pull requests that landed so their hand-ins settle without a GitHub read.

## What the runner needs

A runner key (`vr1.<name>.<hex>` in `~/.verse-runner-key`, mode 600); only its SHA-256 is stored, in D1 `void_code_runners`, added with the Cloudflare account (`wrangler d1 execute`). A wrangler login with Pages edit. No GitHub token, no Cloudflare API token.
