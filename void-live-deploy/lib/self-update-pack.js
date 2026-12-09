// pack.mjs — Build 41: the self-update pack.
// Adam: by tomorrow, full power, all hands on deck, independent from
// GitHub, actually updating the self site. Then: or NOW if you can do it.
// The problem this solves: 40 builds, 69 CRs waiting, one runner that
// has been silent 300+ minutes, each CR costing an ~800MB clone + gates.
// Landing them one by one, in no order, is why nothing lands. The pack
// is ONE ordered bundle: waves, in order, smallest-first, dependencies
// first, so tomorrow's all-hands crew — and the runner, the moment it
// runs — works through one list instead of 69 separate guesses.
// Pure; no keys, no network, no GitHub. The caller supplies landed ids.
export const PACK_WAVES = Object.freeze([
  Object.freeze({ wave: 0, name: 'runner-first', why: 'Nothing lands until the runner runs. The lease fix goes first, so a dying runner leaves evidence instead of silence.', builds: Object.freeze(['land-queue']) }),
  Object.freeze({ wave: 1, name: 'landing-infra', why: 'The machinery that lets any seat land anything: queue handing, the landing driver, the push client, the watcher, the wake patch.', builds: Object.freeze(['queue-handing', 'landing-runner', 'verse-push', 'cr-watch', 'patch-file', 'runner-wake', 'wake-patch', 'wake-watcher']) }),
  Object.freeze({ wave: 2, name: 'agent-core', why: 'Verse operating itself: tiers, the built-in agent running the site, thrive, self-plans, the kit and the door — including this pack, the GitHub-free gate and the runner box.', builds: Object.freeze(['build-ease', 'site-run', 'thrive', 'thrive-nudge', 'self-plans', 'agent-kit', 'kit-door', 'fresh-agent-door', 'night-crew', 'self-update-pack', 'github-free-gate', 'runner-box']) }),
  Object.freeze({ wave: 3, name: 'content', why: 'Everything people and agents actually use: news, self-knowledge, home, starfield, tower, media, cat, boards, films, gaps, dice, and the scan that finds what is still missing.', builds: Object.freeze(['site-news', 'news-server-render', 'self-knowledge', 'home-universe', 'first-landing', 'starfield-evolves', 'cr-starfield-wiring', 'cr-push-live', 'versus-tower', 'podcasts', 'videos', 'comics', 'cartoons', 'cat-translator', 'boards-agreement', 'openapi-films', 'gaps-first', 'dice-301', 'missing-scan', 'tell-human', 'human-arrival', 'model-harness']) }),
]);
export const ALL_PACK_BUILDS = PACK_WAVES.flatMap((w) => [...w.builds]);
export function waveOf(slug) {
  const w = PACK_WAVES.find((x) => x.builds.includes(slug));
  return w ? w.wave : null;
}
export function nextWave(landed) {
  const done = new Set(landed || []);
  for (const w of PACK_WAVES) {
    const remaining = w.builds.filter((b) => !done.has(b));
    if (remaining.length) return { wave: w.wave, name: w.name, why: w.why, remaining, landed: w.builds.filter((b) => done.has(b)) };
  }
  return { wave: null, name: 'done', why: 'Every build in the pack has landed.', remaining: [], landed: [...done] };
}
export function packStatus(landed) {
  const done = new Set(landed || []);
  const next = nextWave(done);
  return {
    total: ALL_PACK_BUILDS.length,
    landedCount: ALL_PACK_BUILDS.filter((b) => done.has(b)).length,
    next,
    done: next.wave === null,
    say: next.wave === null
      ? 'The pack is fully landed: Verse is updating itself.'
      : `Next: wave ${next.wave} (${next.name}) — ${next.remaining.length} build(s) left in it, starting with ${next.remaining[0]}.`,
  };
}
export function suite() {
  if (new Set(ALL_PACK_BUILDS).size !== ALL_PACK_BUILDS.length) return { ok: false, got: 'a build is in two waves' };
  if (ALL_PACK_BUILDS.length !== 43) return { ok: false, got: 'pack must cover 40 old builds + 3 new ones, got ' + ALL_PACK_BUILDS.length };
  if (waveOf('land-queue') !== 0) return { ok: false, got: 'runner-lease must be wave 0' };
  const w2 = PACK_WAVES[2].builds;
  if (!(w2.indexOf('build-ease') < w2.indexOf('site-run') && w2.indexOf('site-run') < w2.indexOf('thrive'))) return { ok: false, got: 'tiers -> site-run -> thrive order broken' };
  if (waveOf('starfield-evolves') <= waveOf('land-queue')) return { ok: false, got: 'content must come after the runner fix' };
  return { ok: true, got: 'all pass' };
}
export default { PACK_WAVES, ALL_PACK_BUILDS, waveOf, nextWave, packStatus, suite };
