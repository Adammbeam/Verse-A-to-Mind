import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const G = JSON.parse(fs.readFileSync(new URL('../void-live-deploy/lib/echo-groups.json', import.meta.url), 'utf8'));
test('every group is a list of YAMNet class numbers (0..520)', () => {
  for (const [g, list] of Object.entries(G.groups)) { assert.ok(list.length > 0, g); for (const i of list) assert.ok(Number.isInteger(i) && i >= 0 && i < 521, g + ' ' + i); }
});
test('only groups with a measured threshold carry a label name, and each has both', () => {
  assert.deepEqual(Object.keys(G.thresholds).sort(), Object.keys(G.names).sort());
  for (const g of Object.keys(G.thresholds)) { assert.ok(G.groups[g]); assert.ok(G.thresholds[g] > 0 && G.thresholds[g] < 1); }
  assert.ok(G.voiceScrub > 0 && G.voiceScrub < 1 && G.groups.voice[0] === 0);
});
