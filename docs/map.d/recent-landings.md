# Recently landed map coverage

- **Sudoku (`void-live-deploy/skills/sudoku.js`):** a locally generated 9×9 puzzle with one solution, conflict highlighting, keyboard and touch input, and no network use.
- **Client work drop (`void-live-deploy/skills/client-work-drop.js`):** a client-facing package of the operational work Verse takes over when it owns systems, monitoring, testing, integrations and handoffs.
- **Verse check (`.github/workflows/verse-check.yml`):** runs the pre-PR and merge gates on pull requests and `cursor/**` pushes after bringing in current `origin/main`.
- **Verse merge (`.github/workflows/verse-merge.yml`):** squash-merges eligible same-repository pull requests after successful checks when they carry `automerge`, plus non-major Dependabot updates. `tools/merge-rearm.mjs` handles the race where a green Verse check meets a pending Devin Review: it re-arms the label, retries at 30s and 60s, then comments an escalation; test `tools/merge-rearm.test.mjs`.
- **Live honesty bench (`tools/bench-live.mjs`):** runs deterministic cases against the live `/api/answer` engine and scores pass, fail or couldn't-tell while checking for instruction leakage.
- **Static tool catalog build (`tools/build-tools-json.mjs`):** prebuilds `tools.static.json` from skill metadata, core tools and MCP definitions so the catalog needs one asset read.
- **Code store (`tools/codestore.mjs`):** a CLI for Verse's HTTP-backed Git store, including status, commit-pack pushes, change-request refs, cloning and fast-forward mirroring to GitHub.
- **Optional local completion (`tools/llama-local.mjs`):** asks llama.cpp for one short local completion and skips cleanly when its binary, model or model file is unavailable.
- **Smolagents team seat (`tools/smolagents-team-agent.py`):** an adapter and tools for joining or using a Verse seat, claiming the next team job and posting results to `#work`.
- **Independent runner (`tools/verse-runner.mjs`):** merges the oldest code-store change request, runs gates, advances main, deploys to Cloudflare Pages, health-checks or rolls back, and can mirror to GitHub.
- **Off-box runner seat (`tools/runner-offbox.mjs`, `runner-offbox/`):** a Worker cron starts one Container (`max_instances = 1`, seat `verse-runner`) that runs `tools/verse-runner.mjs` once. A second tick waits while that container is landing. Not deployed.
- **Wipe guard (`tools/wipe-guard.mjs`):** blocks excessive repository deletions unless explicitly allowed and validates Git Data/Contents API writes against accidental whole-tree replacement.
