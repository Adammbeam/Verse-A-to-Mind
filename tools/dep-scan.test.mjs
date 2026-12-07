// Tests for custom rules + SARIF in lib/code-review.js and OSV.dev dependency scanning in lib/dep-scan.js.
// Run: node --test tools/dep-scan.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruleReview, toSarif } from '../void-live-deploy/lib/code-review.js';
import { parseManifest, checkPackageRisks, checkDependencies } from '../void-live-deploy/lib/dep-scan.js';

test('ruleReview executes safe custom rules and formats findings as SARIF 2.1.0', () => {
  const customRules = [
    { id: 'no-todo-prod', kind: 'risk', langs: ['javascript'], pattern: 'FIXME_PROD', raw: true, message: 'Remove FIXME_PROD marker before shipping.' },
    { id: 'bad-regex', kind: 'bug', pattern: '[unclosed', message: 'Invalid regex is skipped safely.' },
  ];
  const res = ruleReview('const x = 1;\n// FIXME_PROD: tighten auth\n', { lang: 'javascript', customRules });
  assert.ok(res.findings.some((f) => f.rule === 'no-todo-prod' && f.line === 2));

  const sarif = toSarif(res.findings, { uri: 'src/app.js' });
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].results[0].ruleId, 'no-todo-prod');
  assert.equal(sarif.runs[0].results[0].level, 'warning');
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, 'src/app.js');
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.region.startLine, 2);
});

test('parseManifest extracts dependencies from package.json, package-lock.json, requirements.txt, and go.mod', () => {
  const pkg = parseManifest('package.json', JSON.stringify({ dependencies: { lodash: '^4.17.20', latestPkg: 'latest' } }));
  assert.deepEqual(pkg, [{ ecosystem: 'npm', name: 'lodash', version: '4.17.20' }]);

  const lock = parseManifest('package-lock.json', JSON.stringify({ packages: { '': { version: '1.0.0' }, 'node_modules/minimist': { version: '1.2.5' } } }));
  assert.deepEqual(lock, [{ ecosystem: 'npm', name: 'minimist', version: '1.2.5' }]);

  const py = parseManifest('requirements.txt', '# comment\nrequests==2.25.0\nflask>=2.0\n');
  assert.deepEqual(py, [{ ecosystem: 'PyPI', name: 'requests', version: '2.25.0' }]);

  const go = parseManifest('go.mod', 'module example.com/m\nrequire (\n  github.com/gin-gonic/gin v1.9.0\n)\n');
  assert.deepEqual(go, [{ ecosystem: 'Go', name: 'github.com/gin-gonic/gin', version: '1.9.0' }]);
});

test('checkPackageRisks flags install hooks, unpinned versions, and insecure HTTP dependencies', () => {
  const findings = checkPackageRisks(JSON.stringify({
    scripts: { postinstall: 'node setup.js' },
    dependencies: { a: '*', b: 'http://insecure.invalid/pkg.tgz', c: '1.2.3' },
  }));
  const rules = findings.map((f) => f.rule);
  assert.ok(rules.includes('dep-lifecycle-script'));
  assert.ok(rules.includes('dep-unpinned-range'));
  assert.ok(rules.includes('dep-insecure-source'));
});

test('checkDependencies queries OSV.dev batch API and returns SARIF-compatible findings', async () => {
  const fetchFn = async (url, opts) => {
    assert.equal(url, 'https://api.osv.dev/v1/querybatch');
    const body = JSON.parse(opts.body);
    assert.equal(body.queries.length, 2);
    return new Response(JSON.stringify({ results: [{ vulns: [{ id: 'GHSA-1234', summary: 'Prototype pollution' }] }, {}] }), { status: 200 });
  };
  const r = await checkDependencies([
    { ecosystem: 'npm', name: 'lodash', version: '4.17.20' },
    { ecosystem: 'npm', name: 'safe-lib', version: '1.0.0' },
  ], { fetchFn });
  assert.equal(r.ok, true);
  assert.equal(r.checked, 2);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].rule, 'GHSA-1234');
  const sarif = toSarif(r.findings);
  assert.equal(sarif.runs[0].results[0].level, 'error');
});
