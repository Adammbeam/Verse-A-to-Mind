# Post-deploy QA checklist

Run after every Cloudflare Pages or Workers update. Start with the 60-second smoke; go deep only when the change touches input, stage physics, media, generated pages, or rollback.

## 1. Fast smoke and visual invariants

- [ ] `/`, `/api/health`, `/team/`, `/autopilot/`, and `/color/` return 200.
- [ ] No first-party console errors, uncaught exceptions, or failed same-origin requests. Cloudflare's own beacon integrity warning is treated as third-party noise.
- [ ] Homepage is dark from first paint; no white flash.
- [ ] No unrequested banners, copy, or bottom bars are visible.
- [ ] DOM text does not leak raw state such as `{"mode":"full","isActive":true,"isUserDisabled":false}`.
- [ ] No horizontal overflow at desktop or phone width.

Command:

```bash
node tools/live-smoke.mjs --site https://a-to-mind.com --json post-deploy-smoke.json
```

## 2. Input modes and answer cards

- [ ] Normal text ask creates the requested artifact.
- [ ] Follow-up changes the current card.
- [ ] Empty submit is a no-op.
- [ ] Rapid double-submit creates one answer, not duplicates.
- [ ] On-device mode works offline when weights are ready, or fails with a clear message.
- [ ] Microphone grant and denial both have clean behavior (deep mode exercises both).
- [ ] Voice start/stop and transcript handoff do not throw.
- [ ] Cards stream without jitter and fit a 390 px viewport.

## 3. Void stage, physics, and media

- [ ] Five to ten active objects remain responsive.
- [ ] Drag, collision, and off-screen throws do not create scrollbars or stuck half-offscreen items.
- [ ] Releasing the pointer outside the browser does not leave a drag latched.
- [ ] Image, video, and animated content preserve the dark stage.
- [ ] Composed music starts after a user gesture, its Play control changes to Stop, and stop works.
- [ ] A real recording preview advances and pauses cleanly.
- [ ] The sky world opens and dismisses without leaving the stage latched.

Deep command:

```bash
node tools/live-smoke.mjs --site https://a-to-mind.com --deep --json post-deploy-deep.json
```

## 4. Tower page-building and functional parity

- [ ] Generated timers, calculators, media embeds, and mini-tools are interactive, not static mockups.
- [ ] Inputs, buttons, and state updates work.
- [ ] Generated pages cannot force white backgrounds or override the global dark theme.
- [ ] Generated scripts cannot hijack the Ask Verse keyboard shortcut.
- [ ] The page remains usable at phone width.

The deep smoke includes a real Base64 encode/decode interaction, verifies the generated page stays dark and overflow-free, and confirms it does not inject the homepage Ask bar. It also opens a calculator and checks that `calculator 2+2` updates its result.

## 5. Cloudflare update and rollback drills

- [ ] Preview checks pass before production.
- [ ] Record the production build id before the change.
- [ ] Deploy a harmless canary change.
- [ ] Verify `/api/health` and `/build.json` after deploy.
- [ ] Roll back to the prior deployment.
- [ ] Verify health returns `ok: true` and the prior build id is restored.
- [ ] Fetch cache-busted HTML, JS, and CSS to confirm stale assets are gone.
- [ ] Record the drill in the deploy log.

Run the same command against the Pages preview URL first. `.github/workflows/post-deploy-smoke.yml` can be dispatched by hand or called by another workflow; it uploads the JSON report and has read-only repository permissions.

Do not run a production rollback without a harmless canary and an explicit go-ahead. The automated smoke only performs the non-destructive health/build preflight.
