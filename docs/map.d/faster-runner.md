# Faster, parallel runner and gate (2026-12-12)

- **Asked for by Atom:** "can you build it to be better and faster?" and "build multiple".
- **Runner:** `tools/verse-runner.mjs` (batch pass), `tools/runner-multi.mjs` (claims, warm checkout, worktrees, batch plan), `tools/gate-timing.mjs` (phase timer, load-aware worker counts), tests `tools/runner-multi.test.mjs` and `tools/runner-batch.test.mjs`.
- **Gate:** `tools/merge-gate.mjs`, `tools/gate-cache.mjs` (a green merged tree is remembered per main; `MERGE_GATE_FULL=1` or `--full` runs everything uncached), `tools/pool.mjs` (load-aware pool), test `tools/merge-gate-fast.test.mjs`.
- **Several runners:** start `node tools/verse-runner.mjs --watch` more than once; each claims different change requests (one store lock row per change request and commit), the merge lock keeps landings in turn, and one pass lands its green change requests together with one deploy. `--concurrency <n|auto>`, `--batch <n>`, `--lock-wait <sec>`, `--cache <dir>`.
- **Never weakened:** `tools/review-pr.mjs --gate` runs in full on every change request and again on every combined batch tree; main moves by compare and swap; the wipe guard and guard-source still run.
- Ties into: `docs/github-free.md`, `docs/map.d/codestore-cr.md`, `tools/codestore.mjs`, the journal at `/journal/work/`.
