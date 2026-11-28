# How the wiki is written

This file is the only instruction a writer follows. It is short on purpose: a rule that cannot be checked is not a rule.

## What goes where

- **raw** is `domains/inputs/wiki-<topic>/records.jsonl`. Nothing writes it by hand. `tools/wiki-refresh.mjs` appends one record per changed page, through `tools/intake.mjs`, so every line is hash-chained and an edit or a dropped line is caught by `node tools/intake.mjs verify`.
- **wiki** is `domains/wiki/<topic>/<page>.md`. A page is built from raw records and nothing else.
- **never** copy a fact from a wiki page into another wiki page. If two pages need the same fact, both cite the same record.

## Every page carries its provenance

```
---
topic: ai-coding-agents
page: cursor-changelog
sources: [<record id>, <record id>]
rev: 3
updated: 2026-11-28T18:20:00.000Z
---
```

- `sources` lists the record ids the page was built from. A page with an empty list is deleted, not kept.
- `rev` goes up by one each rebuild. A page whose `sources` all still exist and whose `rev` did not change has not been re-derived and is not trusted.
- `updated` is the newest record's `at`, never the clock at write time. That keeps a rebuild with no new evidence a no-op.

## Drift, and how it is stopped

Drift is the failure where each refresh rewrites the page a little and nothing can be compared. Three rules prevent it:

1. **A rebuild with no new record changes nothing.** If no source record is newer than the page's `updated`, the writer leaves the file alone. The refresh step reports `unchanged` and does not call a model at all.
2. **Only the raw text may change a fact.** A writer may reorganise a page, but a claim that is not in a source record is deleted on the next pass. Contradictions are recorded as `contradicts: <record id>` on the page and both records stay.
3. **Old evidence is marked, not deleted.** A record older than 30 days that a page depends on gets `stale: true` on the page front matter. The fact stays, with its date, and the reader is told it may have moved.

## What the wiki is for

It feeds recall, not the surface. `tools/knowledge-build.mjs` turns the records into `void.knowledge.json`, which `lib/brain-recall.js` serves. Nothing in the wiki is shown on the stage as a headline, CTA or offer, and no page becomes a product by being written.

## Refreshing

```
node tools/wiki-refresh.mjs                 # fetch every watch URL, append what changed
node tools/wiki-refresh.mjs --dry           # say what would change, write nothing
node tools/wiki-refresh.mjs --topic domains/wiki/topic.yaml
```

The step is one command with no model call. Writing the pages is a separate job, and it only runs when the refresh reports at least one changed record.
