// The refresh step has one job: append a record when a page changed, and write nothing when it did not.
// Run: node --test tools/wiki-refresh.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { parseTopic, textOf, refresh, loadLedger } from './wiki-refresh.mjs';
import { verify } from './intake.mjs';

const TOPIC = 'topic: test-topic\nsource: wiki-test-topic\nkeep: 200\nwatch:\n  - URL\n';

test('the topic file is read strictly: keys, one list, comments ignored', () => {
  const t = parseTopic('# a comment\ntopic: ai-coding-agents\nkeep: 4000\nwatch:\n  - https://a.test/x\n  - https://b.test/y\n');
  assert.equal(t.topic, 'ai-coding-agents');
  assert.equal(t.keep, 4000);
  assert.deepEqual(t.watch, ['https://a.test/x', 'https://b.test/y']);
  assert.throws(() => parseTopic('watch:\n  - https://a.test/x\n'), /needs a topic/);
  assert.throws(() => parseTopic('topic: t\n'), /at least one watch/);
  assert.throws(() => parseTopic('topic: t\n  - loose item\n'), /list item with no key/);
});

test('the hash is over visible text, so markup churn is not a change', () => {
  const a = textOf('<html><head><style>p{}</style></head><body><p>Hello   world</p></body></html>');
  const b = textOf('<div class="x">Hello world</div>');
  assert.equal(a, 'Hello world');
  assert.equal(b, 'Hello world');
});

test('a new page is appended once, then the same page writes nothing, then a change writes once more', async () => {
  let body = '<html><body><h1>Cursor</h1><p>Version 1.0 shipped.</p></body></html>';
  const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(body); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/changelog';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-'));

  try {
    const topic = parseTopic(TOPIC.replace('URL', url));
    const first = await refresh(topic, { dir });
    assert.equal(first[0].state, 'new');

    const file = path.join(dir, 'domains', 'inputs', 'wiki-test-topic', 'records.jsonl');
    assert.equal(fs.readFileSync(file, 'utf8').trim().split('\n').length, 1, 'one record after the first pass');
    assert.equal(verify(file).ok, true, 'the chain verifies');
    const l1 = loadLedger(dir);
    assert.equal(l1.sources[url].rev, 1, 'the ledger counts one record for this url');
    assert.equal(l1.sources[url].state, 'new');
    assert.ok(l1.sources[url].changed, 'the ledger says when it last changed');

    const second = await refresh(topic, { dir });
    assert.equal(second[0].state, 'unchanged', 'nothing changed, so nothing is written');
    assert.equal(fs.readFileSync(file, 'utf8').trim().split('\n').length, 1, 'still one record');
    assert.equal(loadLedger(dir).sources[url].rev, 1, 'an unchanged page does not bump the revision');

    body = '<html><body><h1>Cursor</h1><p>Version 1.1 shipped.</p></body></html>';
    const third = await refresh(topic, { dir });
    assert.equal(third[0].state, 'changed');
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    assert.equal(lines.length, 2, 'the change is a new line, the old one stays');
    assert.equal(verify(file).ok, true, 'the chain still verifies');
    assert.match(JSON.parse(lines[1]).text, /Version 1\.1/, 'the record carries the new text');
    assert.equal(loadLedger(dir).sources[url].rev, 2, 'the ledger counts the second record');
  } finally {
    server.close();
  }
});

test('a dry run reports the change and writes nothing', async () => {
  const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<p>something</p>'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-dry-'));
  try {
    const topic = parseTopic(TOPIC.replace('URL', url));
    const r = await refresh(topic, { dir, dry: true });
    assert.equal(r[0].state, 'new');
    assert.equal(fs.existsSync(path.join(dir, 'domains', 'inputs', 'wiki-test-topic', 'records.jsonl')), false, 'dry writes no record');
  } finally {
    server.close();
  }
});

test('a page that will not load is reported failed, and is not recorded as empty', async () => {
  const server = createServer((req, res) => { res.writeHead(500); res.end('nope'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-fail-'));
  try {
    const topic = parseTopic(TOPIC.replace('URL', url));
    const r = await refresh(topic, { dir });
    assert.equal(r[0].state, 'failed');
    assert.equal(r[0].why, 'HTTP 500');
    assert.equal(fs.existsSync(path.join(dir, 'domains', 'inputs', 'wiki-test-topic', 'records.jsonl')), false);
  } finally {
    server.close();
  }
});
