import test from 'node:test';
import assert from 'node:assert/strict';
import { generatedTouched } from './generated.mjs';
import { onlyBuildConflicts } from './merge-gate.mjs';
import { behindCount, lockfileRefusal, refusals } from './pre-pr.mjs';

test('a build output in the diff is named, a source file is not', () => {
  assert.deepEqual(generatedTouched(['void-live-deploy/skills/index.json', 'void-live-deploy/skills/order/0100-x', 'tools/pre-pr.mjs']), ['void-live-deploy/skills/index.json']);
});

test('the merge gate regenerates a build output and stops on any other file', () => {
  assert.equal(onlyBuildConflicts(['void-live-deploy/skills/index.json', 'void-live-deploy/sitemap.xml']), true);
  assert.equal(onlyBuildConflicts(['void-live-deploy/skills/index.json', 'void.html']), false);
  assert.equal(onlyBuildConflicts([]), false);
});

test('behind main is the count git prints', () => {
  assert.equal(behindCount('origin/main', 'HEAD', () => ({ status: 0, stdout: '3\n' })), 3);
  assert.equal(behindCount('origin/main', 'HEAD', () => ({ status: 1, stdout: '' })), null);
});

test('the size counts added and removed lines, not build outputs, run records or binaries', async () => {
  const { diffSize } = await import('./pre-pr.mjs');
  const numstat = ['10\t5\ttools/a.mjs', '300\t0\tvoid-live-deploy/skills/index.json', '1\t0\tgrowth/entries/x.json', '-\t-\tvoid-live-deploy/og.png', '7\t3\ttools/bench.json', '2\t2\tlib/{old.js => new.js}'].join('\n');
  const s = diffSize(numstat);
  assert.equal(s.lines, 19);
  assert.deepEqual(s.counted.map((x) => x.file), ['tools/a.mjs', 'lib/new.js']);
});

test('a branch opens only when it is on main and shares no file with another open PR', async () => {
  const { refusals, MAX_LINES } = await import('./pre-pr.mjs');
  const prs = [{ number: 7, title: 'team crew', check: 'green', files: ['void-live-deploy/functions/api/team.js', 'domains/handoff.md'] }, { number: 9, title: 'mine', files: ['tools/x.mjs'] }];
  assert.deepEqual(refusals({ behind: 0, files: ['tools/x.mjs', 'domains/handoff.md'], numstat: '5\t1\ttools/x.mjs', prs, self: 9 }), []);
  assert.equal(MAX_LINES, 1000, 'the size limit is 1000 changed lines');
  const [behind] = refusals({ behind: 2, files: ['tools/x.mjs'], numstat: '1\t0\ttools/x.mjs', prs: [] });
  assert.match(behind, /2 commit\(s\) behind main/);
  assert.deepEqual(refusals({ behind: 0, files: ['tools/x.mjs'], numstat: '999\t0\ttools/x.mjs', prs: [] }), [], 'a change of up to 1000 changed lines is not refused for its size');
  assert.match(refusals({ behind: 0, files: ['tools/x.mjs'], numstat: '50000\t3000\ttools/x.mjs', prs: [] }).join('\n'), /53000 changed lines, more than 1000/, 'a change over 1000 changed lines is refused');
  const [hot] = refusals({ behind: 0, files: ['void-live-deploy/functions/api/team.js'], numstat: '3\t1\tvoid-live-deploy/functions/api/team.js', prs });
  assert.match(hot, /open PR #7 .* also changes void-live-deploy\/functions\/api\/team\.js/);
  assert.deepEqual(refusals({ behind: 0, files: ['tools/families.mjs'], numstat: '1\t1\ttools/families.mjs', prs: [{ number: 5, title: 'other skill', files: ['tools/families.mjs'] }] }), [], 'a one-line family addition is settled on merge, so two skill PRs may both touch it');
  assert.deepEqual(refusals({ behind: 0, files: ['void-live-deploy/functions/api/team.js'], numstat: '3\t1\tx', prs: null }), [], 'no PR list (offline): the overlap is not judged');
  const [gen] = refusals({ behind: 0, files: ['void-live-deploy/skills/guide.json'], numstat: '1\t1\tvoid-live-deploy/skills/guide.json', prs: [] });
  assert.match(gen, /written at deploy/);
  assert.deepEqual(refusals({ behind: 0, files: ['void-live-deploy/skills/guide.json', 'void-live-deploy/skills/families.json'], numstat: '1\t1\tvoid-live-deploy/skills/guide.json\n1\t1\tvoid-live-deploy/skills/families.json', prs: [], fresh: ['void-live-deploy/skills/guide.json', 'void-live-deploy/skills/families.json'] }), []);
  const [deployOnly] = refusals({ behind: 0, files: ['void-live-deploy/self.json'], numstat: '1\t1\tvoid-live-deploy/self.json', prs: [], fresh: ['void-live-deploy/self.json'] });
  assert.match(deployOnly, /written at deploy/, 'a deploy-only copy is refused even when a generator calls it fresh');
  const [handEdited] = refusals({ behind: 0, files: ['void-live-deploy/skills/guide.json'], numstat: '1\t1\tvoid-live-deploy/skills/guide.json', prs: [], stale: ['void-live-deploy/skills/guide.json'] });
  assert.match(handEdited, /do not match what their sources write/);
});

test('a lockfile only moves in a dependency lane or with its manifest', () => {
  assert.match(lockfileRefusal({ files: ['package-lock.json'], branch: 'fix/copied-card-text' }), /non-dependency branch/);
  assert.match(lockfileRefusal({ files: 'package-lock.json\n', branch: '' }), /unknown/);
  assert.equal(lockfileRefusal({ files: ['package.json', 'package-lock.json'], branch: 'fix/x' }), '', 'manifest and lockfile move together');
  assert.equal(lockfileRefusal({ files: ['package-lock.json'], branch: 'dependabot/dev-tools-123' }), '');
  assert.equal(lockfileRefusal({ files: ['package-lock.json'], branch: 'deps/bump-sdk' }), '');
  assert.equal(lockfileRefusal({ files: ['package-lock.json'], branch: 'feature/x', allowLock: true }), '');
  assert.equal(lockfileRefusal({ files: ['tools/a.mjs'], branch: 'feature/x' }), '');
  const [lock] = refusals({ behind: 0, files: ['package-lock.json'], numstat: '3\t3\tpackage-lock.json', prs: [], branch: 'fix/x' });
  assert.match(lock, /non-dependency branch/);
});

test('a tree wipe is refused, and a new skill must be in the index', async () => {
  const { refusals } = await import('./pre-pr.mjs');
  const [wipe] = refusals({ behind: 0, files: ['domains/growth-inbox.md'], numstat: '7\t0\tdomains/growth-inbox.md', prs: [], deleted: 10665, treeSize: 10666 });
  assert.match(wipe, /delete 10665 files/);
  assert.deepEqual(refusals({ behind: 0, files: ['domains/growth-inbox.md'], numstat: '7\t0\tdomains/growth-inbox.md', prs: [], deleted: 10665, treeSize: 10666, allowWipe: true }), []);
  const [gap] = refusals({ behind: 0, files: ['void-live-deploy/skills/order/1896-stage-pdf', 'void-live-deploy/skills/stage-pdf.js', 'void-live-deploy/skills/index.json'], numstat: '80\t0\tvoid-live-deploy/skills/stage-pdf.js', prs: [], indexNames: ['pdf-tools'] });
  assert.match(gap, /stage-pdf/);
  assert.match(gap, /index.json/);
  // when index.json is not committed, the deploy regenerates it, so no gap is reported
  assert.deepEqual(refusals({ behind: 0, files: ['void-live-deploy/skills/order/1896-stage-pdf', 'void-live-deploy/skills/stage-pdf.js'], numstat: '80\t0\tvoid-live-deploy/skills/stage-pdf.js', prs: [], indexNames: ['pdf-tools'] }), []);
});

test('growth feeds, proof files and growth entries are shared-ok across open PRs', async () => {
  const { SHARED_OK, overlapping } = await import('./pre-pr.mjs');
  for (const f of ['void-live-deploy/growth.atom', 'void-live-deploy/growth.proof.json', 'growth.atom', 'growth.proof.json']) {
    assert.ok(SHARED_OK.includes(f), f + ' is in SHARED_OK');
  }
  const sharedFiles = [
    'void-live-deploy/growth.atom',
    'void-live-deploy/growth.proof.json',
    'growth.atom',
    'growth.proof.json',
    'growth/entries/2026-11-27-a.json',
    'void-live-deploy/growth/entries/2026-11-27-b.json',
  ];
  const prs = [{ number: 42, title: 'other growth PR', check: 'green', files: [...sharedFiles, 'tools/other.mjs'] }];
  assert.deepEqual(overlapping(sharedFiles, prs), []);
  assert.deepEqual(overlapping([...sharedFiles, 'tools/other.mjs'], prs), [{ number: 42, title: 'other growth PR', shared: ['tools/other.mjs'] }]);
  assert.deepEqual(overlapping(['tools/test_void.mjs'], [{ number: 43, title: 'another card', files: ['tools/test_void.mjs', 'tools/x.mjs'] }]), [],
    'one browser-suite section per page PR is not a collision');
});

test('a PR that shares only growth run logs with an open PR clears every refusal; a look-alike path does not', async () => {
  const { refusals, overlapping } = await import('./pre-pr.mjs');
  const logs = ['void-live-deploy/growth.atom', 'void-live-deploy/growth.proof.json', 'growth/entries/20261127T002210Z-opencode-1576f528.json', 'void-live-deploy/growth/entries/x.json'];
  const prs = [{ number: 112, title: 'to-store', files: [...logs, 'tools/local-ship.mjs'] }];
  // the #112 / #114 case from the 2026-11-27 audit: only run logs in common, so the PR may open
  assert.deepEqual(refusals({ behind: 0, files: [...logs, 'team/app.js'], numstat: '3\t0\tteam/app.js', prs }), []);
  // a path that only looks like a run log is still a clash
  const near = overlapping(['growth/entries-old/x.json', 'void-live-deploy/growth.atom.bak'], [{ number: 7, title: 'x', check: 'green', files: ['growth/entries-old/x.json', 'void-live-deploy/growth.atom.bak'] }]);
  assert.deepEqual(near[0].shared, ['growth/entries-old/x.json', 'void-live-deploy/growth.atom.bak']);
});

test('overlap waits only for a live older pull request, and generated files do not count', async () => {
  const { refusals, overlapping } = await import('./pre-pr.mjs');
  const file = 'tools/lane.mjs';
  const numstat = '4\t1\ttools/lane.mjs';
  const now = Date.parse('2026-11-27T12:00:00Z');
  const newer = { number: 21, title: 'newer', created_at: '2026-11-27T11:00:00Z', files: [file] };
  const gate = (other) => refusals({ behind: 0, files: [file], numstat, prs: [other, newer], self: 21, now });
  const base = { number: 10, title: 'older', created_at: '2026-11-20T00:00:00Z', files: [file] };
  assert.match(gate({ ...base, check: 'green' })[0], /open PR #10/);
  assert.deepEqual(gate({ ...base, check: 'red', pushed_at: '2026-11-27T11:30:00Z' }), []);
  assert.deepEqual(gate({ ...base, check: 'green', draft: true }), []);
  assert.deepEqual(gate({ ...base, check: 'green', labels: ['hold'] }), []);
  assert.match(gate({ ...base, check: 'pending', pushed_at: '2026-11-27T11:00:00Z' })[0], /open PR #10/);
  assert.deepEqual(gate({ ...base, check: 'pending', pushed_at: '2026-11-27T09:00:00Z' }), []);
  assert.deepEqual(refusals({ behind: 0, files: [file], numstat, prs: [{ ...base, check: 'green' }, { ...newer, check: 'green' }], self: 10, now }), [], 'the older pull request is not held by the newer one');
  const gen = ['void-live-deploy/skills/index.json', 'skills/index.json', 'void-live-deploy/sitemap.xml', 'void-live-deploy/catalog/tools.json', 'void-live-deploy/tools/index.html'];
  assert.deepEqual(overlapping(gen, [{ number: 3, title: 'generated', check: 'green', files: gen }], 9), []);
  assert.deepEqual(overlapping([...gen, file], [{ number: 3, title: 'generated', check: 'green', files: [...gen, file] }], 9), [{ number: 3, title: 'generated', shared: [file] }]);
});
