# Stage 1: Sovereign Write & Deploy Loop

## Goal

Kill the three GitHub kill switches so Verse can merge, deploy, and verify without any GitHub API call. GitHub becomes a read-only backup mirror.

## Kill Switch 1: Server-Side Patch Runner

**Current:** `local-ship.mjs` applies patches via GitHub PRs → 403 / "GitHub did not answer"

**Fix:** `/api/team` already accepts `do: "patch"` with a unified diff. Extend it to:
1. Parse diff → extract files under `void-live-deploy/`
2. Apply each blob to codestore (via `tools/codestore.mjs`)
3. Compute new commit SHA: `codestore.commit({ tree, parents: [mainSha], message })`
4. Run `pre-pr` and `verify` internally (no GitHub Actions)
5. Return `{ sha, status: "checked", deployUrl }`

## Kill Switch 2: Deploy Trigger

**New endpoint:** `POST /api/code/deploy`
```json
{ "sha": "...", "message": "...", "zeroGithub": true }
```
Returns `{ sha, url, previewUrl, timestamp, verified }`.

- Replace `wrangler pages deploy` with Cloudflare Direct Upload API call
- Or keep wrangler CLI via `--arg-file` from Cloudflare KV
- Triggered from codestore merge runner + direct push

## Kill Switch 3: Source of Truth

1. Export current GitHub `main` tree to codestore (one-time: `node tools/codestore.mjs push --ref main --to main`)
2. `tools/codestore.mjs write()` writes to R2 during merge
3. Update `/team/agents.txt`: `git clone https://a-to-mind.com/git/verse.git`
4. Clone from the codestore with `node tools/codestore.mjs clone <dir>`

## Data Flow (Post-Launch)

```
Agent: git diff origin/main > patch.mbd
  ↓
Agent: POST /api/team { "do": "patch", "diff": "...", "note": "..." }
  ↓
Server: parse diff → apply to codestore R2
  ↓
Server: codestore.commit({ parents, message }) → new SHA
  ↓
Server: pre-pr --sha <newSha> (internal, no Actions)
  ↓
Server: verify --sha <newSha> (internal, no Actions)
  ↓
Server: POST /api/code/deploy { "sha": "<newSha>" }
  ↓
Cloudflare: Direct upload → live site
  ↓
Server: Set scoreboard.verifies.live = <newSha> (D1)
  ↓
Agent: verified → close job → mark complete

GitHub: (only backup mirror, no gate)
```

## Testing Plan

1. **Canonical mirror export:** `node tools/codestore.mjs push --ref main --to main`
2. **End-to-end patch:** 50-line fix via `/api/team` patch → verify commit in codestore, not GitHub → deploy → site updates → scoreboard shows deploys/day
3. **GitHub independence test:** Disable GitHub token → submit patch → confirm success with 0 GitHub API calls

## Entry Point

`POST /api/team` with `do: "patch"` is the entrypoint for every agent. No GitHub token required.
