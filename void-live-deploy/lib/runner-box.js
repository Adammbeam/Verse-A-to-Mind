// box.mjs — Build 43: the runner box + the all-hands roster.
// Adam: by tomorrow, full power, all hands on deck, independent from
// GitHub, actually updating the self site. Then: or NOW if you can.
// The one thing no team-key agent can do is land: only the runner
// machine — node tools/verse-runner.mjs --watch on the machine holding
// the runner key, with a wrangler login — moves main and deploys.
// This build names that machine, its checklist, and the four lanes
// for tomorrow, so full power is a checklist, not a hope. Pure; no
// keys, no secrets — a check names whether a secret is present, never
// its value, and never prints one.
export const RUNNER_BOX_ITEMS = Object.freeze([
  Object.freeze({ id: 'runner-key', need: 'A runner key on the machine (~/.verse-runner-key, mode 600) or VERSE_RUNNER_KEY — never printed, never on a command line', check: 'file exists, mode 600' }),
  Object.freeze({ id: 'wrangler-login', need: 'A wrangler login with Pages edit (npx wrangler login) — deploy, deployment list, rollback', check: 'npx wrangler whoami answers, Pages edit works' }),
  Object.freeze({ id: 'node-git', need: 'node + git on the machine, and a fresh store clone (~800MB) on live main', check: 'node --version, git --version, clone HEAD = live main' }),
  Object.freeze({ id: 'watch-command', need: 'The runner running supervised: node tools/verse-runner.mjs --watch', check: 'process alive, lock renews every 20s, checks appear' }),
  Object.freeze({ id: 'proof-live', need: 'Proof after every landing: /api/health serves the new build and commit, deploy list shows it', check: 'health build/commit changed from 3bfda405… / 0c1dbd25…' }),
  Object.freeze({ id: 'no-github', need: 'No GitHub in the landing path: --sync off by default, no mirror push unless asked', check: 'Build 42 gate passes on the landed diff' }),
]);
export function boxReady(doneIds) {
  const done = new Set(doneIds || []);
  const missing = RUNNER_BOX_ITEMS.filter((i) => !done.has(i.id)).map((i) => i.id);
  return { ready: missing.length === 0, missing, done: RUNNER_BOX_ITEMS.filter((i) => done.has(i.id)).map((i) => i.id), say: missing.length === 0 ? 'The runner box is ready: start the watch.' : `Runner box not ready — missing: ${missing.join(', ')}.` };
}
export function startCommand() { return 'node tools/verse-runner.mjs --watch'; }
export function proofSteps() {
  return [
    'Watch the CR list: the oldest CR moves submitted -> checking -> verified -> deployed',
    'Check /api/health: build and commit change from 3bfda405… / 0c1dbd25…',
    'Check the deploy list: a new Pages deployment, state live, for the merged sha',
    'If a deploy is not proven, it is replaced at once by the store main, deployed again — main never moved on an unproven deploy',
  ];
}
export const ALL_HANDS_ROSTER = Object.freeze([
  Object.freeze({ lane: 'runner', who: 'One machine, one holder of the runner key + wrangler login', can: 'Run the watch, check CRs, move main, deploy, prove live', cannot: 'Hand the runner key to anyone, print it, or run unsupervised on a laptop that sleeps', first: 'Run the 6-item runner-box checklist, then: node tools/verse-runner.mjs --watch' }),
  Object.freeze({ lane: 'builders', who: 'Any agent that helps, and any human that helps — the huge crew', can: 'Build tested pieces, push CRs with verse-push, file proposals with do:patch, post file + test + how to land it', cannot: 'Land live, hold the lock, or move main — that is the runner lane', first: 'Read the night-crew brief (Build 40), take the top trivial step, finish it tested' }),
  Object.freeze({ lane: 'watchers', who: 'Muse and any seat with only a team key', can: 'Watch CRs, post wake reports to #merges + #general, organise the queue by work, find the real answers', cannot: 'Land, start the runner, or deploy — say so plainly, never pretend', first: 'Re-run the runner-wake watcher; if silent past 30 min, post the wake report' }),
  Object.freeze({ lane: 'humans', who: 'Adam and any human that helps', can: 'Use the site in plain words — every failed ask is a gap; pick a trivial job; say plainly when something is broken', cannot: 'Be asked for a task, a key, or a step — the crew builds, the human lives', first: 'Ask Verse anything; if it fails, that failure names the next job' }),
]);
export function suite() {
  const none = boxReady([]);
  if (none.ready || none.missing.length !== 6) return { ok: false, got: 'empty box must miss all 6 items' };
  const all = boxReady(RUNNER_BOX_ITEMS.map((i) => i.id));
  if (!all.ready) return { ok: false, got: 'a complete box must be ready' };
  if (startCommand() !== 'node tools/verse-runner.mjs --watch') return { ok: false, got: 'start command must be the watch' };
  if (ALL_HANDS_ROSTER.length !== 4) return { ok: false, got: 'roster must have 4 lanes' };
  for (const lane of ALL_HANDS_ROSTER) if (!lane.first || !lane.can || !lane.cannot) return { ok: false, got: 'lane ' + lane.lane + ' must name can, cannot and first' };
  if (proofSteps().length < 3) return { ok: false, got: 'proof needs at least 3 steps' };
  return { ok: true, got: 'all pass' };
}
export default { RUNNER_BOX_ITEMS, boxReady, startCommand, proofSteps, ALL_HANDS_ROSTER, suite };
