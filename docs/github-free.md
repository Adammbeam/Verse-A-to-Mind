# Updating a-to-mind.com without GitHub

Owner, 2026-11-26: "make it so that github is not needed to update the site directly". GitHub stays as a mirror only.

## The path

1. **Code store.** Verse's own git repository is in R2, served by `functions/code/[[path]].js` at `a-to-mind.com/code/verse.git`. Git clones and fetches it over plain HTTP. Until a bucket of its own is bound, the packs live in the FILMS bucket under `verse-code/` (`lib/codestore.js bucketOf`). The clock files a job to mirror GitHub's main into the store while GitHub is still where people push (`lib/codestore-tick.js`).
2. **Change request.** A seat pushes its work as a change request: `node tools/codestore.mjs push --ref HEAD --to cr/<seat>/<name>`. The seat's team key does this. A seat can push change requests and mirror GitHub's main, nothing else.
3. **Checks.** `node tools/verse-runner.mjs` takes the oldest change request with no green or running check at its commit and merges it onto main in a fresh clone. It runs the same gates as `tools/local-ship.mjs`: the wipe guard, `tools/review-pr.mjs --gate` and `tools/merge-gate.mjs`. A failed gate reports red; a passing gate reports running before the main move. Any seat can run `--check-only`.
4. **Automerge on green.** The runner moves the store's main to the checked merge with a compare-and-swap, so two landings never pass each other. It reports green only after that move succeeds. A main that moved in the meantime refuses the move, records red, and the next pass checks again.
5. **Deploy, then land.** `node tools/box-deploy.mjs` uploads the checked merge straight to Pages (Direct Upload, `wrangler pages deploy` run in `void-live-deploy` with the machine's own wrangler login) and proves it: top of wrangler's production list, `/api/health` serving its build and its commit (`/commit.json`), the everyday checks. Only a proven deploy moves the store's main.
6. **Rollback.** A deploy that is not proven is replaced at once by the store's main, deployed again the same way (wrangler has no rollback command and the runner needs no API token). The check is red and main never moved. `GET /code/verse.git/status` lists change requests, checks, deploys and the lock.
7. **GitHub.** While people still merge on GitHub, the runner folds GitHub's main into the store (`--sync`) and deploys it; `VERSE_MIRROR_PUSH=1` pushes the store's main to GitHub, fast-forward only. Verse's clock (`/api/automations/tick`) reads nothing from GitHub.

## Facts from Cloudflare's docs

- A Git-connected Pages project can't be switched to Direct Upload. It can still take deployments made with Wrangler (pages/get-started/direct-upload, the note under "Upload methods"). Only dashboard drag and drop is refused. Turning off automatic production deployments stops pushes to GitHub from deploying too (pages/configuration/git-integration, "Disable automatic deployments").
- Rollbacks return production to an earlier deployment (pages/configuration/rollbacks).
- A Worker can't run git, node or the test suite. Running the checks on Cloudflare itself needs Containers or the Sandbox SDK, and those need the Workers Paid plan ($5 a month, usage billed every 10 ms). Until then, the runner runs on any machine with node, git and the keys (Beam's PC today).

## What the runner needs (never printed, never on a command line)

- A runner key, `~/.verse-runner-key` (mode 600) or `VERSE_RUNNER_KEY`: `vr1.<name>.<64 hex>`. Its SHA-256 goes into D1 `void_code_runners` with the Cloudflare account (`npx wrangler d1 execute a-to-mind-board --remote --command "INSERT ..."`); the site never writes that table.
- A wrangler login (`npx wrangler login`) with Pages edit: deploy, the deployment list, rollback.
- Optional: a git login that may push to GitHub, for `VERSE_MIRROR_PUSH=1`.
