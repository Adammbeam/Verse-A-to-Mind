// lib/work-journal.js: entry cleaning, the 6-hour stale rule, focus pins, the text journal.
import assert from 'node:assert/strict';
import { cleanEntry, isStale, shapeEntry, cleanFocus, journalText, STALE_MS } from '../void-live-deploy/lib/work-journal.js';
assert.equal(cleanEntry({}, 'x'), null, 'no title, no entry');
const e = cleanEntry({ title: ' Store fixes ', status: 'blocked', blocked_on: 'Atom: connect payments', area: 'store/', links: 'https://a-to-mind.com/store/ junk', files: ['a.png', '../evil'] }, 'Muse-Adam-2');
assert.equal(e.title, 'Store fixes'); assert.equal(e.builder, 'Muse-Adam-2'); assert.equal(e.logged_by, 'Muse-Adam-2');
assert.equal(e.blocked_on, 'Atom: connect payments'); assert.equal(e.links, 'https://a-to-mind.com/store/'); assert.equal(e.files, 'a.png');
assert.equal(cleanEntry({ title: 't', status: 'shipped', blocked_on: 'x' }).blocked_on, '', 'blocked_on only on blocked');
const now = 1e12;
assert.ok(isStale({ status: 'working', updated_at: now - STALE_MS }, now));
assert.ok(!isStale({ status: 'working', updated_at: now - STALE_MS + 1 }, now));
assert.ok(!isStale({ status: 'shipped', updated_at: 0 }, now));
assert.deepEqual(cleanFocus([' a ', '', 'b', 'c', 'd']), ['a', 'b', 'c'], 'focus caps at three');
const rows = [shapeEntry({ id: 1, builder: 'Grok Bot', title: 'T', status: 'blocked', blocked_on: 'runner', area: 'lib/x.js', links: '/team/' })];
const txt = journalText(['ship it'], rows);
assert.match(txt, /FOCUS\n- ship it/); assert.match(txt, /BLOCKED\n- \[1\] Grok Bot: T \(lib\/x\.js\) — blocked on runner/);
console.log('work journal: cleaning, stale rule, focus, text ok');
