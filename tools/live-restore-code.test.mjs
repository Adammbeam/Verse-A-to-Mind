// Live copies of code-runner.js, collections.js, and dep-scan.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSnippet, toAutomationRule } from '../void-live-deploy/lib/code-runner.js';
import { renderSiteHtml } from '../void-live-deploy/lib/collections.js';
import { checkPackageRisks } from '../void-live-deploy/lib/dep-scan.js';

test('live code runner, collections, and dependency scan', () => {
  assert.equal(runSnippet('1 + 1').result, 2);
  assert.equal(runSnippet('process.exit(1)').ok, false);
  assert.equal(toAutomationRule({ name: 'note', everyMinutes: 60, noteText: 'hi' }).rule.when.every, 60);
  const page = renderSiteHtml({ title: '<script>', blocks: [{ type: 'hero', heading: '<b>' }] });
  assert.ok(page.includes('&lt;script&gt;') && !page.includes('<script>'));
  assert.equal(checkPackageRisks(JSON.stringify({ scripts: { postinstall: 'echo hi' }, dependencies: { left: '*' } })).length, 2);
});
