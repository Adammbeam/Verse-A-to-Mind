# Per-runner Cloudflare tokens

Each runner deploys with its own token. A box named `verse-runner-box` does not reuse the token from another box, and it does not use the account keymaster.

## What to make

1. In the Cloudflare account, create an API token whose only permission is Account, Cloudflare Pages, Edit.
2. Name it for that runner (`verse-runner-box`, or whichever machine it is).
3. Save it as that runner's `CLOUDFLARE_API_TOKEN`, next to `CLOUDFLARE_ACCOUNT_ID`. Do not commit it, do not paste it into a chat, and do not copy it onto a second runner.
4. When the runner is retired, revoke that token in Cloudflare. Revoking one runner does not stop the others.

The token is deploy-only. It is not a Workers AI token and it is not `CF_KEYMASTER_TOKEN`.

## The empty-value guard

`tools/verse-runner.mjs` reads the token through `runnerSecrets` in `tools/runner-token-guard.mjs`. A missing, empty or blank value is refused before any request is sent. The refusal names the variable and does not print the value. `refuseEmptySecret` is the same check for a caller that is about to store a secret.

```
node tools/runner-token-guard.mjs
```

exits 0 when the runner still goes through that guard, and 1 if a later edit sends the raw environment value or writes an empty literal.
