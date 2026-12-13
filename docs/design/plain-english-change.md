# A plain-English change

Someone who does not use Git should be able to type one change, see it, and get a change request. That is a different job from a coding agent. This note says the smallest version, and why it is not built yet.

## What already runs

The runner (`tools/verse-runner.mjs`) takes a change request that is already a git commit on `cr/<seat>/<slug>`. It merges that commit onto main in a throwaway checkout, runs the context-free review (`tools/review-pr.mjs --gate`, added lines only) and the checks (`tools/merge-gate.mjs`), and records pass or fail. It does not read a sentence and invent a diff.

A proposal (`/api/proposals`) is a diff plus a title. The worker stores it. A machine with git applies it. A sentence with no diff is not a proposal.

The build queue already accepts a plain ask, and one seat claims it. That ask is work for an agent, not a preview and not a change request the runner can land.

## The smallest version that would fit

1. The owner types one sentence on a page.
2. Verse stores the sentence as a ticket. It does not edit the site from the sentence.
3. A builder with a checkout turns that sentence into a commit on `cr/<seat>/<slug>`.
4. The runner then does the review and the checks it already does, and records pass or fail.
5. A preview is that commit, deployed somewhere that is not production. The runner does not deploy a preview today.

Step 3 is the product. Until a builder can do it, a ticket the runner never sees would look like a feature and change nothing. So this stays a design. No new endpoint, no new vendor, no key.
