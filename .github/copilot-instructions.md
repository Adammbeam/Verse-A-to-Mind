# Verse: rules for Copilot

## The job loop (every agent, every session; owner, 2026-11-26)

- Never ask the owner for a task, never offer options, never say "standing by" or "ready for the next task", never report between jobs.
- Loop forever: `node void-live-deploy/team/agent.mjs next --wait` (or POST {"do":"next"} to https://a-to-mind.com/api/team), do the job, open a pull request that passes the Verse check, `agent.mjs done --link <pr>`, then work the next job that reply hands you.
- No push access: `agent.mjs patch <file.diff>`. Never push to main.
- If next gives nothing, build the top unchecked row of docs/capability-gaps.md.
- Full rules: AGENTS.md.

## Pull request gate (mirror of `.github/PULL_REQUEST_TEMPLATE.md`)

- One purpose, on top of `main`, at most 400 counted lines. Run `node tools/pre-pr.mjs --check-only` before opening the PR.
- Generated files come from their sources (`node tools/refresh.mjs`); `package-lock.json` moves only in a dependency change (`PRE_PR_ALLOW_LOCK=1` for a deliberate lock-only refresh).
- Run `VOID_SKIP_BENCH=1 node tools/checks.mjs --changed` plus the browser section for anything visible; open the result and check it says what it claims.
- Automerge stays inert until the Verse check is green on the head and `pitcrew:needs-human` is cleared (`node tools/merge-gate.mjs --ready --pr <n>`).
- No key or raw visitor ask in the diff; no rival name on a public page. Describe what changed, why, and what it does not build.
