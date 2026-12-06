# Runner off the agent box

**Starts when:** the `verse-runner-offbox` Worker cron fires (`*/5 * * * *` in `runner-offbox/wrangler.toml`), or a person posts to `/land` with a bearer `VOID_OWNER_TOKEN`.

**What it does:** one Durable Object named `verse-runner` reads the code store's `/status`. `tools/runner-offbox.mjs` picks the same oldest `cr/*` ref as `tools/verse-runner.mjs`. If that seat's container is not already landing, the Worker starts one Container (`max_instances = 1`). The image clones the code store and runs `node tools/verse-runner.mjs` once. That command takes the code-store merge lock, runs the gates, moves main, deploys, and health-checks. A second tick logs a skip while the container is up or inside the one-minute boot window.

**Reuses:** `tools/verse-runner.mjs` (the landing), its lock (`acquireLock` / `releaseLock`), and the container shape in `verse-computer/` (node + git image, secret names only, not deployed). `verse-computer` still runs `tools/local-ship.mjs` for a different job. This seat does not.

**Command:** `node --test tools/runner-offbox.test.mjs`

**How to tell it worked:** the Worker log says `verse-runner-offbox: start cr/<seat>/<slug>`, then the runner says `live:`. A tick that overlaps says `verse-runner-offbox: skip (runner already landing)`. The change request's state on the store becomes `verified` when health passes, the same as a machine running `verse-runner.mjs`.

**What it will not do:** deploy itself, create a Cloudflare account, set a secret, or print a secret value. Containers need the Workers Paid plan. Do not run `wrangler deploy` for this Worker until that spend is approved. The image is not built here.

**Mistakes:** importing `verse-runner.mjs` into the Worker (it needs node and git, which a Worker does not have). Calling `container.start()` without `enableInternet: true` (the clone, the Pages deploy, and `/api/health` all leave the container). Starting a second container for the same seat. Putting a token in the Dockerfile or the entrypoint.
