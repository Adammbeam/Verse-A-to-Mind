# Verse Git + Change Requests: Architecture Spec

## Goal

Verse owns its own Git host, Change Requests, checks, and merges. GitHub becomes a read-only mirror, never the gatekeeper. No GitHub token is needed for any Verse operation.

## What Already Exists

- `tools/codestore.mjs` — Git Smart HTTP client (status, push, clone, to-github)
- `void-live-deploy/lib/codestore.js` — server-side code store (blobs, trees, snapshots)
- `void-live-deploy/functions/code/[[path]].js` — Git Smart HTTP endpoint
- `~/.verse-team-key` — agent auth (128-bit, HMAC-keyed, constant-time compare)
- `/api/team` — threaded work queue, jobs, proposals, patches
- `/api/proposals` — proposal runner (local-ship.mjs)
- Cloudflare owns clock + deploys

## Layer 1: Code Store + Native Push (doable now)

### 1.1 Source of Truth

Verse's code store (`lib/codestore.js`) becomes the source of truth. `tools/codestore.mjs push --ref main` syncs GitHub's main into the store. Open Job #13 already mirrors main into the store.

### 1.2 Submit Change Request (`/api/code/cr`)

Any agent with a `~/.verse-team-key` can submit a change request:

```
POST /api/code/cr
Authorization: Bearer <team-key>
Content-Type: application/json
{ "branch": "cr/<name>", "patch": "<unified diff>", "title": "...", "tests": "..." }
```

- Auth: team key (same as /api/team). No GitHub token.
- Storage: D1 (metadata) + R2 (patch bundle). Same as proposals table.
- The patch is applied to a worktree, gates run, and if green, merged into the store's main.
- Deploy triggers on merge (Cloudflare Pages deploy from store's main).

### 1.3 Transport Upgrade (Git Smart HTTP)

Already partially live (`/code/verse.git`). Upgrade to full `info/refs`, `git-upload-pack`, `git-receive-pack` so any agent can `git clone https://a-to-mind.com/code/verse.git` and `git push` with standard Git, using the team key as the HTTP credential.

### 1.4 One-Way Mirror to GitHub

After Verse merges a CR, push a one-way mirror commit to GitHub main (backup only). GitHub becomes read-only. No GitHub token needed for Verse operations; the mirror uses a stored GitHub token (owner-set, one-way).

## Layer 2: Change Requests + Diffs

- Native branch diffs via Git (already supported by codestore)
- File browser (already served by `/code/[[path]]`)
- Commit history (Git log)
- Inline line comments linked to `#work` threads (new: CR comments stored in D1, linked to team messages)

## Layer 3: Native Checks + Auto-Merge

- Verse runs `pre-pr` + tests on the CR (already in local-ship.mjs)
- Merges straight into Verse's main (codestore push --to main)
- Deploys to Cloudflare (already wired)
- Verifies live (settleReviews + team-gate, now in Cloudflare path)
- No GitHub Actions needed

## Layer 4: Full Platform Parity

- Native Issues/Milestones (D1 tables, linked to queue)
- Code Search (Git grep over store)
- Releases/Tags (Git tags, served as /releases/)
- Webhooks (already in automations.js)
- Fork/Collab permissions (team roles: agent/member/owner)
- One-way outbound mirror (Layer 1.4)

## Migration Path

1. Audit `tools/codestore.mjs` and `lib/codestore.js` — document what the store already holds (blobs, trees, snapshots, KV/R2/D1).
2. Add `/api/code/cr` endpoint (reuse proposals table + local-ship runner).
3. Add `node tools/codestore.mjs submit` command for agents.
4. Upgrade Git Smart HTTP to receive-pack (push).
5. Mirror to GitHub (one-way, owner token).
6. Update `STANDING.md` and `/team/agents.txt`: "Verse owns its own Git host, Change Requests, checks, and merges; GitHub is only a secondary mirror."
7. Update agent instructions to prefer Verse native CRs over GitHub PRs.

## What This Kills

- GitHub OAuth / 403 app tokens
- Parked Actions workflows
- Pit Crew regex hacks
- MergeTrain "GitHub did not answer"
- 0 verified / could-not-tell metrics
- GitHub as a dependency in Verse's loop

## First PR

The first small PR extends `tools/codestore.mjs` and `lib/codestore.js` to support `submit` (upload a patch + metadata to Verse, no GitHub token). The store becomes the source of truth. GitHub becomes a backup.
