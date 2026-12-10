// Live routines restored from the public site (void-live-deploy/lib/verse-routines.js) and the clock that calls them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { slotOf, dueRoutines, ROUTINES, routinesTick, missTopics, frontierOf } from '../void-live-deploy/lib/verse-routines.js';
import { onRequestPost } from '../void-live-deploy/functions/api/automations/tick.js';

test('verse routines: slots, gaps, and a tick that does not call out when the slot is not claimed', async () => {
  const voice = ROUTINES.find((r) => r.id === 'voice');
  assert.equal(slotOf(voice, Date.parse('2026-06-01T10:00:00Z')), null);
  assert.equal(slotOf(voice, Date.parse('2026-06-01T19:30:00Z')), '2026-06-01');
  const noon = Date.parse('2026-06-01T19:30:00Z');
  assert.ok(dueRoutines({}, noon).some((r) => r.id === 'voice'));
  assert.ok(!dueRoutines({ voice: '2026-06-01' }, noon).some((r) => r.id === 'voice'));
  assert.deepEqual(missTopics([{ ask: 'weather tomorrow', count: 3 }, { ask: 'hello', count: 1 }]).map((t) => t.topic), ['weather', 'other']);
  assert.deepEqual(frontierOf({ open: [{ ask: 'a lamp', state: 'open' }, { ask: 'shipped one', state: 'shipped' }], wishlist: [{ item: 'a bell', free: '' }] }), [{ kind: 'open', text: 'a lamp' }, { kind: 'wish', text: 'a bell' }]);
  assert.deepEqual(await routinesTick(null), { skipped: 'no database' });
  let fetched = 0;
  const api = { bind() { return api; }, async run() { return { meta: { changes: 0 } }; }, async first() { return null; }, async all() { return { results: [] }; } };
  const out = await routinesTick({ DB: { prepare() { return api; } } }, noon, { fetch: async () => { fetched += 1; return new Response('no'); }, say: async () => { throw new Error('chat down'); } });
  assert.equal(fetched, 0);
  assert.deepEqual(out, {});
  const denied = await onRequestPost({ request: new Request('https://a-to-mind.com/api/automations/tick', { method: 'POST' }), env: {} });
  assert.equal(denied.status, 401);
});
