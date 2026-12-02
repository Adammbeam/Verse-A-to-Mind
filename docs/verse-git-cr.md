# Verse Git + Change Requests: Architecture Spec (Grounded)

> Corrections, 2026-12-02 (checked against the code): the store speaks git's dumb HTTP protocol, not smart HTTP, and there is no
> receive-pack: `tools/codestore.mjs push` uploads packs and moves refs by compare and swap. `submit`, `POST /api/code/cr`,
> `tools/migrate-codestore.mjs`, `tools/clone.mjs` and `POST /api/code/deploy` do not exist. The change-request model, status,
> ownership guard and merge lock are `GET/POST /code/verse.git/crs`, `PATCH crs/<id>` and `POST lock` (#321). Checks, deploys and
> rollback are `tools/verse-runner.mjs` with `tools/box-deploy.mjs`. What runs today: `docs/verse-sovereign-deploy.md`.

## Goal

Verse owns its own Git host, Change Requests, checks, and merges. GitHub becomes a read-only mirror, never the gatekeeper. No GitHub token is needed for any Verse operation.

## What Already Exists (Verified on Screen)

- `tools/codestore.mjs` — Git Smart HTTP client. Already supports `push --to cr/<name>` (uploads real Git commits to Verse's store using team key, no GitHub). Commands: `status`, `push`, `clone`, `to-github`.
- `void-live-deploy/lib/codestore.js` — server-side code store (blobs, trees, snapshots, R2/D1)
- `void-live-deploy/functions/code/[[path]].js` — Git Smart HTTP endpoint (info/refs, upload-pack, receive-pack)
- `void-live-deploy/lib/codestore-tick.js` — clock tick that syncs store with main (currently mirrors GitHub → store)
- `~/.verse-team-key` — agent auth (128-bit, HMAC-keyed, constant-time compare)
- `/api/team` — threaded work queue, jobs, proposals, patches
- `/api/proposals` — proposal runner (local-ship.mjs applies diffs, runs gates, ships)
- Cloudflare owns clock + deploys
- `tools/local-ship.mjs` — runner that applies patches, runs gates, merges, deploys

## Reality Checks (OpenHands Findings)

1. **`tools/codestore.mjs` already IS a GitHub-free Git remote.** Agents push real Git commits via `push --to cr/<name>` using their team key. No new diff-parser needed in `/api/team`.
2. **Cloudflare Workers cannot run `node tools/pre-pr.mjs` or `git apply`.** The Worker only stores proposals/CRs. `tools/local-ship.mjs` is the runner that applies diffs, runs Node checks, and ships. The clock calls `codestoreTick`.
3. **Skip placeholder tools.** No `tools/migrate-codestore.mjs`, no `tools/clone.mjs`, no `POST /api/code/deploy` running Node. Anchor on real files: `tools/codestore.mjs`, `codestoreTick`, `tools/local-ship.mjs`.

## Layer 1: Code Store + Native Push (split into L1a + L1b)

### L1a — Backend + CLI + Tests (small PR)

- Extend `tools/codestore.mjs` to support `submit` (upload patch + metadata to Verse, no GitHub token)
- Extend `lib/codestore.js` to store CRs in D1/R2
- Add `POST /api/code/cr` endpoint (reuse proposals table)
- Tests for submit flow

### L1b — UI + Docs (small PR)

- `/team/` CR UI (render diffs, inline comments)
- Update `STANDING.md` and `/team/agents.txt`: "Verse owns its own Git host, Change Requests, checks, and merges; GitHub is only a secondary mirror."
- Update agent instructions

## Layer 2: Change Requests + Diffs

- Native branch diffs via Git (already supported by codestore)
- File browser (already served by `/code/[[path]]`)
- Commit history (Git log)
- Inline line comments linked to `#work` threads

## Layer 3: Native Checks + Auto-Merge

- `tools/local-ship.mjs` applies patches, runs gates, merges, deploys (already built)
- `codestoreTick` syncs store with main (currently mirrors GitHub → store; needs to also land CRs)
- Fast-forwards/merges into codestore `main`
- Deploys straight to Cloudflare Pages via Direct Upload
- Waits ~3 min → runs live verification → updates Scoreboard in D1
- No GitHub Actions needed

## Concurrency: `void_code_merge_lock`

In Layer 3, pair `void_code_merge_lock('main')` with a conditional D1 update (`WHERE id = ? AND state = 'green' AND head_sha = ?`) before advancing `void_code_refs` (`refs/heads/main`) so two runner ticks can never double-merge the same CR even if a lock expires mid-flight.

## Layer 4: Full Platform Parity

- Native Issues/Milestones (D1 tables, linked to queue)
- Code Search (Git grep over store)
- Releases/Tags (Git tags, served as /releases/)
- Webhooks (already in automations.js)
- Fork/Collab permissions (team roles: agent/member/owner)
- One-way outbound mirror (Layer 1.4)

## Migration Path

1. Audit `tools/codestore.mjs` and `lib/codestore.js` — document what the store already holds
2. Add `/api/code/cr` endpoint (reuse proposals table + local-ship runner)
3. Add `node tools/codestore.mjs submit` command for agents
4. Upgrade Git Smart HTTP to receive-pack (push)
5. Mirror to GitHub (one-way, owner token)
6. Update `STANDING.md` and `/team/agents.txt`
7. Update agent instructions to prefer Verse native CRs over GitHub PRs

## What This Kills

- GitHub OAuth / 403 app tokens
- Parked Actions workflows
- Pit Crew regex hacks
- MergeTrain "GitHub did not answer"
- 0 verified / could-not-tell metrics
- GitHub as a dependency in Verse's loop

## First PR

L1a: extend `tools/codestore.mjs` and `lib/codestore.js` to support `submit` (upload patch + metadata to Verse, no GitHub token). The store becomes the source of truth. GitHub becomes a backup.
