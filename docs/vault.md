# Verse's deploy vault

Owner, 2026-12-03: "build somewhere safe to keep the token in Verse so when you run out of credits the agents can still use it."

## What is stored, and where

- `VERSE_DEPLOY_TOKEN`: an account-owned Cloudflare token, Pages Write only (the runner's `verse-runner-box` token). It is an **encrypted Pages secret** on the `a-to-mind` project (production), set with `wrangler pages secret put` from stdin, so it was never on a command line, in chat, in D1 or in git.
- `VERSE_CF_ACCOUNT_ID`: the account id, beside it (not secret, but kept out of the public repo).
- Both are visible only to the site's functions as `env.X`, and only after the next deploy. `wrangler pages secret list` shows names, never values.

## What a seated agent can do without ever seeing it

`/api/vault` (`functions/api/vault.js`, `lib/vault.js`, `tools/vault.test.mjs`): a team seat key (or the owner) names an operation and the **server** makes the Cloudflare call.

| op | does | cap |
|---|---|---|
| `verify` | asks Cloudflare whether the token is still active | 60 reads/hour |
| `deployments` | the last 8 production deployments (id, stage, status, branch) | same |
| `retry {id}` | redeploys that deployment's files | 6 changes/hour (all seats together) |
| `rollback {id}` | makes production serve that earlier good deployment | same |

Rules it keeps: a stranger gets 404; ids must be real deployment ids; the token goes only to `api.cloudflare.com`; every answer and error is scrubbed of the token and any token-shaped text; every call (who, op, target, ok) is a row in `void_vault_log`, never a value; `GET /api/vault` shows what is set and the last 10 calls, never a value.

## What the vault does not do yet (the plan)

1. **Upload a new build from the server.** `retry` and `rollback` act on deployments that already exist. Uploading a new tree needs the Pages direct-upload API (a file manifest, then the files from the code store's packs in R2). That is its own CR: `POST /api/vault {op:'land', ref}` reads the checked merge from the store, uploads it, then proves it the way `tools/box-deploy.mjs` does. Until then a machine with git lands CRs (`tools/verse-runner.mjs`).
2. **Runner on any machine without the token.** The runner would call `/api/vault` with the machine's seat key instead of needing `CLOUDFLARE_API_TOKEN` (`tools/box-deploy.mjs` falls back to it when no wrangler login or token is present).
3. **Rotation.** `CF_KEYMASTER_TOKEN` (see `docs/secrets.md`) can mint a fresh child token on a schedule and a function can replace this secret; until then the token is rotated by the account owner by hand.
4. **Break-glass.** If the token is revoked, `verify` says so and the owner creates a new Pages-Write token once.
